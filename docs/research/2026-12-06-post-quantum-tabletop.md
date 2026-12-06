# Portfolio research register: post-quantum readiness tabletop (2026-12-06)
This is a public-safe research pointer, not a real incident or a verified vulnerability report. A hypothetical sudden loss of RSA/ECC/DH trust would affect authentication and key exchange differently. Independent symmetric protections and local services may survive. NIST ML-KEM, ML-DSA and SLH-DSA standards are available; deployment and trust-chain readiness must be verified.

Canonical private study: https://github.com/Parris-Tech-Services/ResearchAtlas/blob/main/docs/internal-research/2026-12-06-public-key-collapse.md

Portfolio follow-up: inventory cryptography and trust boundaries; distinguish passive confidentiality from active authentication; validate vendor readiness, independently authenticated updates, rollback and offline continuity. Keep sensitive deployment details and personal/client records private. No production changes or attack testing performed.

## Primary references
- ASD migration guidance: https://www.cyber.gov.au/publication/planning-for-post-quantum-cryptography
- NIST standards: https://csrc.nist.gov/news/2024/postquantum-cryptography-fips-approved
- Cloudflare authentication/key agreement roadmap: https://blog.cloudflare.com/project-quantum-leap/
- OpenSSL 3.5: https://openssl-library.org/post/2025-04-08-openssl-35-final-release/
- OpenSSH PQ guidance: https://www.openssh.org/pq.html
- ACSC incident planning: https://www.cyber.gov.au/publication/cyber-security-incident-response-planning-practitioner-guidance
