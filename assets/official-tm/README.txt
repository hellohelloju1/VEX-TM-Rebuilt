Official TM display protocol compatibility resources

schema.json contains the recovered proto2 wire field descriptions used by the bounded native decoder. Certificate/key/public-key DER files preserve the original TM protocol's shared client/server TLS identity. They are protocol compatibility material, not a user's tournament password. Original ownership is retained. No official display executable or Python runtime is included.

The v1 X.509 certificate lacks SANs and cannot pass webpki's v3-only parser. The client pins its exact DER bytes, checks its expiry, verifies the TLS handshake's RSA signature using the pinned public key, and verifies the bundled client's signing key matches that public key. It never accepts arbitrary certificates or disables handshake signature verification. The tournament's challenge/response password check remains mandatory on servers that require it.

The shared protocol identity does not establish a particular event server's identity by itself; use the intended local network server address and tournament password. Native requests are restricted to display data and cannot change a tournament or enable field hardware.
