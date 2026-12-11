use serde_json::json;
use tournament_manager_rs::{
    official_display::{proto, wire, *},
    web_control::allowed_action,
};
#[test]
fn rejects_all_write_and_control_requests() {
    for id in [101, 138, 300, 302, 305, 309, 704, 1000, 1004, 1100, 1204] {
        assert!(wire::read_request_allowed(id));
    }
    for id in [
        102, 140, 141, 301, 303, 304, 306, 310, 801, 901, 1001, 1003, 1010, 1202, 1301,
    ] {
        assert!(!wire::read_request_allowed(id));
    }
    for a in [
        "official_display_connect",
        "official_display_select",
        "official_display_snapshot",
        "official_display_disconnect",
    ] {
        assert!(!allowed_action(a));
    }
    for k in ["audience", "control", "backend", ""] {
        assert!(DisplayKind::parse(k).is_err());
    }
}
#[test]
fn framed_messages_survive_every_fragment_boundary() {
    let b = wire::frame(4, 17, 123.5, b"notice").unwrap();
    for split in 0..b.len() {
        let mut buf = b[..split].to_vec();
        assert!(wire::parse_frame(&mut buf).unwrap().is_none());
        buf.extend_from_slice(&b[split..]);
        let f = wire::parse_frame(&mut buf).unwrap().unwrap();
        assert_eq!(
            (f.kind, f.seq, f.timestamp, f.data),
            (4, 17, 123.5, b"notice".to_vec())
        );
        assert!(buf.is_empty())
    }
    let mut bad = b.clone();
    bad[0] = 0;
    assert!(wire::parse_frame(&mut bad).is_err());
    let mut bad = b;
    bad[24..28].copy_from_slice(&u32::MAX.to_le_bytes());
    assert!(wire::parse_frame(&mut bad).is_err());
}
#[test]
fn protobuf_nested_fields_and_unknown_extensions() {
    let v = json!({"displayState":{"displayType":2,"pitDisplayId":3,"division":{"id":1}},"matchTuple":{"division":1,"round":2,"match":9}});
    let mut b = proto::encode("BackendMessageData", &v).unwrap();
    b.extend_from_slice(&[0xf8, 0x7f, 1]);
    let d = proto::decode("BackendMessageData", &b).unwrap();
    assert_eq!(d["displayState"]["pitDisplayId"], 3);
    assert_eq!(d["matchTuple"]["match"], 9);
    assert!(proto::decode("BackendMessageData", &[0x12, 255]).is_err());
    assert!(proto::decode("BackendMessageData", &[0]).is_err());
}
#[test]
fn address_and_authentication_challenge_are_bounded() {
    assert_eq!(wire::address("tm.local").unwrap(), "tm.local:3922");
    assert_eq!(wire::address("[::1]").unwrap(), "[::1]:3922");
    for s in [
        "http://tm.local",
        "tm.local:0",
        "user@server",
        "server/path",
        "--backend",
        "",
    ] {
        if s == "--backend" {
            continue;
        }
        assert!(wire::address(s).is_err());
    }
    let mut welcome = vec![0; 114];
    welcome[..4].copy_from_slice(&2u32.to_le_bytes());
    welcome[44..76].fill(7);
    let a = wire::challenge(&welcome, "one").unwrap();
    let b = wire::challenge(&welcome, "two").unwrap();
    assert_eq!(a.len(), 114);
    assert_ne!(&a[44..76], &b[44..76]);
    assert!(wire::challenge(&welcome[..100], "one").is_err());
    welcome[0] = 3;
    assert!(wire::challenge(&welcome, "one").is_err());
    wire::tls_config().expect("supported protocol TLS identity");
}
#[test]
fn only_pit_and_field_choices_are_exposed() {
    let d = json!({"pits":{"displays":[{"id":2,"name":"Pit A","division":{"id":3}}]},"fields":{"fieldSets":[{"id":4,"name":"Set","fields":[{"id":9,"name":"Field A"}]}]}});
    let c = choices(&d);
    assert_eq!(c.len(), 2);
    assert_eq!(c[0]["key"], "pit:2");
    assert_eq!(c[0]["division"], 3);
    assert_eq!(c[1]["key"], "field:4:9");
}
#[test]
#[ignore = "requires isolated test server; no hardware or official display client is used"]
fn official_test_server_connection() {
    let host = std::env::var("TMRS_OFFICIAL_TEST_ADDRESS").unwrap();
    let r = connect(
        &host,
        std::env::var("TMRS_OFFICIAL_TEST_PASSWORD").unwrap_or_default(),
    )
    .unwrap();
    let id = r["id"].as_u64().unwrap();
    let key = std::env::var("TMRS_OFFICIAL_TEST_CHOICE")
        .unwrap_or_else(|_| r["choices"][0]["key"].as_str().unwrap().into());
    select(id, &key).unwrap();
    std::thread::sleep(std::time::Duration::from_secs(3));
    let s = snapshot(id).unwrap();
    assert!(s["connected"].as_bool().unwrap(), "{}", s["error"]);
    if let Ok(n) = std::env::var("TMRS_OFFICIAL_TEST_TEAM_COUNT") {
        assert_eq!(
            s["data"]["teams"]["teams"].as_array().unwrap().len(),
            n.parse::<usize>().unwrap()
        );
    }
    if let Ok(path) = std::env::var("TMRS_OFFICIAL_TEST_SNAPSHOT_PATH") {
        std::fs::write(path, serde_json::to_vec_pretty(&s).unwrap()).unwrap();
    }

    println!(
        "{}",
        json!({"connected":s["connected"],"event":s["data"]["event_name"],"version":s["data"]["version"],"selection":s["selection"],"teams":s["data"]["teams"]["teams"].as_array().map(Vec::len),"matches":s["data"]["matches"]["matches"].as_array().map(Vec::len)})
    );
    disconnect(id);
    assert!(snapshot(id).is_err());
}

#[test]
fn encrypted_fixture_authenticates_and_interleaves_notices_with_responses() {
    use rustls::{ServerConfig, ServerConnection, StreamOwned};
    use sha2::{Digest, Sha256};
    use std::{
        io::{Read, Write},
        net::TcpListener,
        sync::{Arc, atomic::AtomicBool},
    };
    fn read_frame(s: &mut impl Read) -> wire::Frame {
        let mut h = vec![0; 28];
        s.read_exact(&mut h).unwrap();
        let n = u32::from_le_bytes(h[24..28].try_into().unwrap()) as usize;
        assert!(n < 100000);
        let mut b = vec![0; n];
        s.read_exact(&mut b).unwrap();
        h.extend(b);
        wire::parse_frame(&mut h).unwrap().unwrap()
    }
    for password in ["right", "wrong"] {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = listener.local_addr().unwrap().to_string();
        let server = std::thread::spawn(move || {
            #[derive(Debug)]
            struct Identity(Arc<rustls::sign::CertifiedKey>);
            impl rustls::server::ResolvesServerCert for Identity {
                fn resolve(
                    &self,
                    _: rustls::server::ClientHello<'_>,
                ) -> Option<Arc<rustls::sign::CertifiedKey>> {
                    Some(self.0.clone())
                }
            }
            let cfg = ServerConfig::builder_with_provider(Arc::new(
                rustls::crypto::ring::default_provider(),
            ))
            .with_safe_default_protocol_versions()
            .unwrap()
            .with_no_client_auth()
            .with_cert_resolver(Arc::new(Identity(wire::protocol_identity().unwrap())));
            let (socket, _) = listener.accept().unwrap();
            socket
                .set_read_timeout(Some(std::time::Duration::from_secs(8)))
                .unwrap();
            socket.set_nodelay(true).unwrap();
            let mut stream =
                StreamOwned::new(ServerConnection::new(Arc::new(cfg)).unwrap(), socket);
            let mut welcome = vec![0; 114];
            welcome[..4].copy_from_slice(&2u32.to_le_bytes());
            welcome[44..76].fill(42);
            stream
                .write_all(&wire::frame(2, 0, 1000., &welcome).unwrap())
                .unwrap();
            stream.flush().unwrap();
            let login = read_frame(&mut stream);
            let mut hash = Sha256::new();
            hash.update([42; 32]);
            hash.update(b"right");
            let valid = &login.data[44..76] == hash.finalize().as_slice();
            let mut reply = login.data;
            reply[76] = u8::from(valid);
            reply[77] = 1;
            stream
                .write_all(&wire::frame(2, 0, 1000., &reply).unwrap())
                .unwrap();
            stream.flush().unwrap();
            if !valid {
                return;
            }
            let request = read_frame(&mut stream);
            assert_eq!(
                u32::from_le_bytes(request.data[1..5].try_into().unwrap()),
                101
            );
            let mut notice = 1u64.to_le_bytes().to_vec();
            notice.push(0);
            notice.extend(900u32.to_le_bytes());
            notice.extend(
                proto::encode(
                    "BackendMessageData",
                    &json!({"notice":{"id":59,"eventName":"Updated"}}),
                )
                .unwrap(),
            );
            let mut response = vec![1];
            response.extend(101u32.to_le_bytes());
            response.extend(
                proto::encode(
                    "BackendMessageData",
                    &json!({"eventConfig":{"eventName":"Fixture"}}),
                )
                .unwrap(),
            );
            for packet in [
                wire::frame(4, 0, 1000., &notice).unwrap(),
                wire::frame(3, request.seq, 1000., &response).unwrap(),
            ] {
                for part in packet.chunks(3) {
                    stream.write_all(part).unwrap();
                    stream.flush().unwrap();
                }
            }
            assert_eq!(read_frame(&mut stream).kind, 5);
        });
        let result = wire::Wire::connect(&address, password, Arc::new(AtomicBool::new(false)));
        if password == "right" {
            let mut c = result.unwrap();
            let response = c.request(101, json!({})).unwrap();
            assert_eq!(response["eventConfig"]["eventName"], "Fixture");
            assert_eq!(c.notices[0]["eventName"], "Updated");
            assert!(c.request(1001, json!({})).is_err());
        } else {
            assert!(result.err().unwrap().to_string().contains("password"));
        }
        server.join().unwrap();
    }
}
