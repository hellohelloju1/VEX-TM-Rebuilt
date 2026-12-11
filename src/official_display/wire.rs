use super::proto;
use anyhow::{Context, Result, bail, ensure};
use rustls::{
    ClientConfig, ClientConnection, DigitallySignedStruct, SignatureScheme, StreamOwned,
    client::danger::{HandshakeSignatureValid, ServerCertVerified, ServerCertVerifier},
    pki_types::{CertificateDer, PrivateKeyDer, PrivatePkcs1KeyDer, ServerName, UnixTime},
};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{
    io::{ErrorKind, Read, Write},
    net::{TcpStream, ToSocketAddrs},
    sync::{
        Arc,
        atomic::{AtomicBool, Ordering},
    },
    time::{Duration, Instant},
};
pub const CERT: &[u8] = include_bytes!("../../assets/official-tm/certificate.der");
const KEY: &[u8] = include_bytes!("../../assets/official-tm/client-key.der");
pub const MAGIC: u32 = 1439907242;
pub const LIMIT: usize = 16 * 1024 * 1024;
#[derive(Debug)]
struct PinnedCertificate;
impl ServerCertVerifier for PinnedCertificate {
    fn verify_server_cert(
        &self,
        end: &CertificateDer<'_>,
        _: &[CertificateDer<'_>],
        _: &ServerName<'_>,
        _: &[u8],
        now: UnixTime,
    ) -> std::result::Result<ServerCertVerified, rustls::Error> {
        if end.as_ref() != CERT {
            return Err(rustls::Error::General(
                "Official TM server certificate does not match the supported protocol identity"
                    .into(),
            ));
        }
        // This v1 certificate has no SAN. Verify its exact DER identity, rather than
        // disabling certificate validation or accepting any self-signed certificate.
        if now.as_secs() > 2145916799 {
            return Err(rustls::Error::General(
                "Official TM protocol certificate has expired".into(),
            ));
        }
        Ok(ServerCertVerified::assertion())
    }
    fn verify_tls12_signature(
        &self,
        m: &[u8],
        c: &CertificateDer<'_>,
        sig: &DigitallySignedStruct,
    ) -> std::result::Result<HandshakeSignatureValid, rustls::Error> {
        verify_signature(m, c, sig)
    }
    fn verify_tls13_signature(
        &self,
        m: &[u8],
        c: &CertificateDer<'_>,
        sig: &DigitallySignedStruct,
    ) -> std::result::Result<HandshakeSignatureValid, rustls::Error> {
        verify_signature(m, c, sig)
    }
    fn supported_verify_schemes(&self) -> Vec<SignatureScheme> {
        vec![
            SignatureScheme::RSA_PSS_SHA256,
            SignatureScheme::RSA_PSS_SHA384,
            SignatureScheme::RSA_PSS_SHA512,
            SignatureScheme::RSA_PKCS1_SHA256,
            SignatureScheme::RSA_PKCS1_SHA384,
            SignatureScheme::RSA_PKCS1_SHA512,
        ]
    }
}
fn verify_signature(
    message: &[u8],
    cert: &CertificateDer<'_>,
    sig: &DigitallySignedStruct,
) -> std::result::Result<HandshakeSignatureValid, rustls::Error> {
    use ring::signature::*;
    if cert.as_ref() != CERT {
        return Err(rustls::Error::General("Unrecognized TM certificate".into()));
    }
    let algorithm = match sig.scheme {
        SignatureScheme::RSA_PKCS1_SHA256 => &RSA_PKCS1_2048_8192_SHA256,
        SignatureScheme::RSA_PKCS1_SHA384 => &RSA_PKCS1_2048_8192_SHA384,
        SignatureScheme::RSA_PKCS1_SHA512 => &RSA_PKCS1_2048_8192_SHA512,
        SignatureScheme::RSA_PSS_SHA256 => &RSA_PSS_2048_8192_SHA256,
        SignatureScheme::RSA_PSS_SHA384 => &RSA_PSS_2048_8192_SHA384,
        SignatureScheme::RSA_PSS_SHA512 => &RSA_PSS_2048_8192_SHA512,
        _ => {
            return Err(rustls::Error::General(
                "Unsupported TM signature algorithm".into(),
            ));
        }
    };
    UnparsedPublicKey::new(
        algorithm,
        include_bytes!("../../assets/official-tm/public-key.der"),
    )
    .verify(message, sig.signature())
    .map_err(|_| rustls::Error::General("Invalid TM TLS handshake signature".into()))?;
    Ok(HandshakeSignatureValid::assertion())
}
/// Original TM uses an X.509 v1 identity. Keep its exact certificate and verify
/// the matching signing key explicitly; webpki's v3-only parser cannot load it.
pub fn protocol_identity() -> Result<Arc<rustls::sign::CertifiedKey>> {
    let key = rustls::crypto::ring::sign::any_supported_type(&PrivateKeyDer::Pkcs1(
        PrivatePkcs1KeyDer::from(KEY.to_vec()),
    ))?;
    ensure!(
        key.public_key().is_some_and(
            |p| p.as_ref() == include_bytes!("../../assets/official-tm/public-spki.der")
        ),
        "TM identity key mismatch"
    );
    Ok(Arc::new(rustls::sign::CertifiedKey::new(
        vec![CertificateDer::from(CERT.to_vec())],
        key,
    )))
}
#[derive(Debug)]
struct ClientIdentity(Arc<rustls::sign::CertifiedKey>);
impl rustls::client::ResolvesClientCert for ClientIdentity {
    fn resolve(
        &self,
        _: &[&[u8]],
        _: &[SignatureScheme],
    ) -> Option<Arc<rustls::sign::CertifiedKey>> {
        Some(self.0.clone())
    }
    fn has_certs(&self) -> bool {
        true
    }
}
pub fn tls_config() -> Result<Arc<ClientConfig>> {
    let config =
        ClientConfig::builder_with_provider(Arc::new(rustls::crypto::ring::default_provider()))
            .with_safe_default_protocol_versions()?
            .dangerous()
            .with_custom_certificate_verifier(Arc::new(PinnedCertificate))
            .with_client_cert_resolver(Arc::new(ClientIdentity(protocol_identity()?)));
    Ok(Arc::new(config))
}
#[derive(Debug)]
pub struct Frame {
    pub kind: u32,
    pub seq: u64,
    pub timestamp: f64,
    pub data: Vec<u8>,
}
pub fn frame(kind: u32, seq: u64, timestamp: f64, data: &[u8]) -> Result<Vec<u8>> {
    ensure!(data.len() <= LIMIT, "TM message too large");
    let mut b = Vec::with_capacity(28 + data.len());
    b.extend(MAGIC.to_le_bytes());
    b.extend(timestamp.to_le_bytes());
    b.extend(kind.to_le_bytes());
    b.extend(seq.to_le_bytes());
    b.extend((data.len() as u32).to_le_bytes());
    b.extend(data);
    Ok(b)
}
pub fn parse_frame(buffer: &mut Vec<u8>) -> Result<Option<Frame>> {
    if buffer.len() < 28 {
        return Ok(None);
    }
    ensure!(
        u32::from_le_bytes(buffer[0..4].try_into()?) == MAGIC,
        "Not a supported official TM server"
    );
    let n = u32::from_le_bytes(buffer[24..28].try_into()?) as usize;
    ensure!(n <= LIMIT, "Official TM message exceeds 16 MB");
    if buffer.len() < 28 + n {
        return Ok(None);
    }
    let f = Frame {
        timestamp: f64::from_le_bytes(buffer[4..12].try_into()?),
        kind: u32::from_le_bytes(buffer[12..16].try_into()?),
        seq: u64::from_le_bytes(buffer[16..24].try_into()?),
        data: buffer[28..28 + n].to_vec(),
    };
    ensure!(f.timestamp.is_finite(), "Invalid TM clock");
    buffer.drain(..28 + n);
    Ok(Some(f))
}
pub fn address(value: &str) -> Result<String> {
    let value = value.trim();
    ensure!(
        !value.is_empty() && value.len() <= 255,
        "Enter the server hostname or IP address"
    );
    ensure!(
        !value.contains("://")
            && !value
                .chars()
                .any(|c| c.is_whitespace() || matches!(c, '/' | '\\' | '@' | '?' | '#' | '\0')),
        "Use a hostname or IP address, optionally followed by :3922"
    );
    let result = if value.starts_with('[') {
        if value.ends_with(']') {
            format!("{value}:3922")
        } else {
            value.to_owned()
        }
    } else if value.matches(':').count() > 1 {
        bail!("Put IPv6 addresses in brackets, for example [::1]:3922")
    } else if value.contains(':') {
        value.to_owned()
    } else {
        format!("{value}:3922")
    };
    let port = result
        .rsplit_once(':')
        .and_then(|(_, p)| p.parse::<u16>().ok())
        .context("Invalid server port")?;
    ensure!(port > 0, "Invalid server port");
    Ok(result)
}
pub fn challenge(welcome: &[u8], password: &str) -> Result<Vec<u8>> {
    ensure!(welcome.len() == 114, "Unsupported TM handshake length");
    ensure!(
        u32::from_le_bytes(welcome[..4].try_into()?) == 2,
        "Unsupported official TM protocol version"
    );
    let mut b = vec![0; 114];
    b[..4].copy_from_slice(&2u32.to_le_bytes());
    let mut uuid: [u8; 16] = rand::random();
    uuid[6] = (uuid[6] & 15) | 64;
    uuid[8] = (uuid[8] & 63) | 128;
    b[4..20].copy_from_slice(&uuid);
    let mut hash = Sha256::new();
    hash.update(&welcome[44..76]);
    hash.update(password.as_bytes());
    b[44..76].copy_from_slice(&hash.finalize());
    let name = b"Rust TM display (read-only)";
    b[78..78 + name.len()].copy_from_slice(name);
    Ok(b)
}
/// Deliberately a closed list, with no SET, SEND_NOTICE, backup or control calls.
pub fn read_request_allowed(id: u32) -> bool {
    matches!(
        id,
        101 | 103
            | 107
            | 121
            | 127
            | 138
            | 142
            | 300
            | 302
            | 305
            | 309
            | 311
            | 704
            | 708
            | 1000
            | 1004
            | 1100
            | 1204
            | 1300
            | 1305
    )
}
pub struct Wire {
    stream: StreamOwned<ClientConnection, TcpStream>,
    buffer: Vec<u8>,
    seq: u64,
    pub server_id: Vec<u8>,
    pub client_id: [u8; 16],
    pub last_notice: u64,
    pub timezone: i32,
    pub stamp: f64,
    pub stamp_at: Instant,
    pub notices: Vec<Value>,
    cancel: Arc<AtomicBool>,
}
impl Wire {
    pub fn connect(host: &str, password: &str, cancel: Arc<AtomicBool>) -> Result<Self> {
        Self::open(host, password, cancel, None, None)
    }
    pub fn reconnect(&self, host: &str, password: &str) -> Result<Self> {
        Self::open(
            host,
            password,
            self.cancel.clone(),
            Some((self.client_id, self.last_notice, self.seq)),
            Some(&self.server_id),
        )
    }
    fn open(
        host: &str,
        password: &str,
        cancel: Arc<AtomicBool>,
        resume: Option<([u8; 16], u64, u64)>,
        expected: Option<&[u8]>,
    ) -> Result<Self> {
        let addrs = address(host)?
            .to_socket_addrs()
            .context("Could not resolve official TM server")?
            .collect::<Vec<_>>();
        ensure!(!addrs.is_empty(), "No address found for server");
        let mut socket = None;
        for addr in addrs.iter().take(4) {
            if cancel.load(Ordering::Relaxed) {
                bail!("Connection cancelled")
            }
            if let Ok(s) = TcpStream::connect_timeout(addr, Duration::from_secs(3)) {
                socket = Some(s);
                break;
            }
        }
        let socket = socket.context(
            "Official TM server did not respond. Check its address, port 3922 and firewall.",
        )?;
        socket.set_nodelay(true)?;
        socket.set_read_timeout(Some(Duration::from_millis(200)))?;
        socket.set_write_timeout(Some(Duration::from_secs(4)))?;
        let conn = ClientConnection::new(
            tls_config()?,
            ServerName::try_from("vex-tournament-manager")?,
        )?;
        let mut wire = Self {
            stream: StreamOwned::new(conn, socket),
            buffer: Vec::new(),
            seq: resume.map(|r| r.2).unwrap_or(1),
            server_id: Vec::new(),
            client_id: [0; 16],
            last_notice: 0,
            timezone: 0,
            stamp: 0.,
            stamp_at: Instant::now(),
            notices: Vec::new(),
            cancel,
        };
        let welcome = wire.next(Duration::from_secs(8))?;
        ensure!(
            matches!(welcome.kind, 1 | 2),
            "Unexpected official TM welcome"
        );
        let mut response = challenge(&welcome.data, password)?;
        if let Some(expected) = expected {
            ensure!(
                welcome.data[4..20] == *expected,
                "Server tournament changed. Connect again to choose its displays."
            );
        }
        if let Some((uuid, last, _)) = resume {
            response[4..20].copy_from_slice(&uuid);
            response[20..28].copy_from_slice(&last.to_le_bytes());
            wire.last_notice = last;
        }
        wire.client_id.copy_from_slice(&response[4..20]);
        wire.server_id = welcome.data[4..20].to_vec();
        wire.timezone = i32::from_le_bytes(welcome.data[110..114].try_into()?);
        wire.send(2, 0, &response)?;
        let accepted = wire.next(Duration::from_secs(5))?;
        ensure!(accepted.data.len() == 114, "Invalid TM login response");
        ensure!(
            accepted.data[76] != 0,
            "Tournament password was not accepted"
        );
        ensure!(
            accepted.data[77] != 0,
            "Official TM rejected the display session"
        );
        Ok(wire)
    }
    fn send(&mut self, kind: u32, seq: u64, data: &[u8]) -> Result<()> {
        let bytes = frame(kind, seq, self.now(), data)?;
        self.stream.write_all(&bytes)?;
        self.stream.flush()?;
        Ok(())
    }
    pub fn now(&self) -> f64 {
        self.stamp + self.stamp_at.elapsed().as_secs_f64()
    }
    fn next(&mut self, timeout: Duration) -> Result<Frame> {
        let deadline = Instant::now() + timeout;
        loop {
            if self.cancel.load(Ordering::Relaxed) {
                bail!("Connection closed")
            }
            if let Some(f) = parse_frame(&mut self.buffer)? {
                self.stamp = f.timestamp;
                self.stamp_at = Instant::now();
                return Ok(f);
            }
            ensure!(
                Instant::now() < deadline,
                "Official TM server response timed out"
            );
            let mut b = [0; 16384];
            match self.stream.read(&mut b) {
                Ok(0) => bail!("Official TM server disconnected"),
                Ok(n) => {
                    ensure!(
                        self.buffer.len() + n <= LIMIT + 28,
                        "TM frame exceeds limit"
                    );
                    self.buffer.extend_from_slice(&b[..n])
                }
                Err(e)
                    if matches!(
                        e.kind(),
                        ErrorKind::WouldBlock | ErrorKind::TimedOut | ErrorKind::Interrupted
                    ) => {}
                Err(e) => return Err(e).context("Official TM TLS connection failed"),
            }
        }
    }
    fn notice(&mut self, data: &[u8]) -> Result<()> {
        ensure!(data.len() >= 13, "Truncated TM notice");
        let id = u64::from_le_bytes(data[..8].try_into()?);
        let body = &data[8..];
        ensure!(body.len() >= 5, "Truncated TM notice body");
        if u32::from_le_bytes(body[1..5].try_into()?) == 900 {
            let n = proto::decode("BackendMessageData", &body[5..])?;
            self.notices.push(n["notice"].clone());
            ensure!(self.notices.len() <= 2048, "Too many queued TM notices")
        }
        self.send(5, 0, &id.to_le_bytes())?;
        self.last_notice = id;
        Ok(())
    }
    pub fn request(&mut self, id: u32, data: Value) -> Result<Value> {
        ensure!(
            read_request_allowed(id),
            "Official display request is not read-only"
        );
        let mut b = vec![0];
        b.extend(id.to_le_bytes());
        b.extend(proto::encode("BackendMessageData", &data)?);
        let seq = self.seq;
        self.seq += 1;
        self.send(2, seq, &b)?;
        let deadline = Instant::now() + Duration::from_secs(6);
        loop {
            let f = self.next(deadline.saturating_duration_since(Instant::now()))?;
            match f.kind {
                4 => self.notice(&f.data)?,
                3 => {
                    ensure!(f.seq == seq && f.data.len() >= 5, "Mismatched TM response");
                    ensure!(
                        u32::from_le_bytes(f.data[1..5].try_into()?) == id,
                        "Mismatched TM request identifier"
                    );
                    ensure!(
                        f.data[0] == 1,
                        "Official TM does not support display data request {id}"
                    );
                    return proto::decode("BackendMessageData", &f.data[5..]);
                }
                _ => bail!("Unexpected TM frame during display request"),
            }
        }
    }
    pub fn poll(&mut self) -> Result<()> {
        // Idle timeouts are normal; keep any fragmented frame in the buffer.
        match self.next(Duration::from_millis(150)) {
            Ok(f) => {
                ensure!(f.kind == 4, "Unexpected idle TM message");
                self.notice(&f.data)
            }
            Err(e) if e.to_string() == "Official TM server response timed out" => Ok(()),
            Err(e) => Err(e),
        }
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rejects_unpinned_certificates() {
        let cert = CertificateDer::from(vec![1, 2, 3]);
        let name = ServerName::try_from("vex-tournament-manager").unwrap();
        assert!(
            PinnedCertificate
                .verify_server_cert(&cert, &[], &name, &[], UnixTime::now())
                .is_err()
        );
    }
}
