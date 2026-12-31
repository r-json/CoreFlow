//! Property tests: generated claims must encode exactly as claim-format.md
//! section 2 says, match the independent reference encoder on a shared corpus,
//! and be refused when malformed.
//!
//! Runs 10,000 claims by default. `COREFLOW_PROPERTY_RUNS` lowers it for the
//! mutation checks, which rerun the suite once per mutant.

mod common;

use common::{outcome, Failure, Host, HostClient};
use coreflow_attest::testutils::MockIssuer;
use coreflow_attest::{preimage, AttestError, Claim, ReplayMode};
use proptest::prelude::*;
use proptest::test_runner::{Config, TestRunner};
use serde_json::Value;
use sha2::{Digest, Sha256};
use soroban_sdk::testutils::{storage::Persistent as _, Ledger};
use soroban_sdk::xdr::{ContractId, Hash, ScAddress, ToXdr};
use soroban_sdk::{Address, BytesN, Env, TryFromVal};
use std::path::PathBuf;

fn runs() -> u32 {
    std::env::var("COREFLOW_PROPERTY_RUNS").map_or(10_000, |v| v.parse().unwrap())
}

/// A fresh environment every so often keeps the host's object table small.
const CLAIMS_PER_ENV: u32 = 100;

fn new_env() -> Env {
    // Snapshots would write one file per environment.
    let env = Env::new_with_config(soroban_sdk::testutils::EnvTestConfig {
        capture_snapshot_at_drop: false,
    });
    env.cost_estimate().budget().reset_unlimited();
    env
}

fn sha(data: &[u8]) -> [u8; 32] {
    Sha256::digest(data).into()
}

fn contract_address(env: &Env, hash: [u8; 32]) -> Address {
    Address::try_from_val(env, &ScAddress::Contract(ContractId(Hash(hash)))).unwrap()
}

/// A claim as plain values, independent of any `Env`.
#[derive(Debug, Clone)]
struct Raw {
    network_id: [u8; 32],
    contract: [u8; 32],
    issuer: [u8; 32],
    claim_type: [u8; 32],
    subject: [u8; 32],
    payload_hash: [u8; 32],
    payload_encoding: u32,
    unique: bool,
    nonce: u64,
    claim_id: [u8; 32],
    issued_at: u64,
    expires_at: u64,
}

impl Raw {
    fn claim(&self, env: &Env) -> Claim {
        let b = |a: &[u8; 32]| BytesN::from_array(env, a);
        Claim {
            issuer: b(&self.issuer),
            claim_type: b(&self.claim_type),
            subject: b(&self.subject),
            payload_hash: b(&self.payload_hash),
            payload_encoding: self.payload_encoding,
            replay_mode: if self.unique {
                ReplayMode::UniqueId
            } else {
                ReplayMode::Sequence
            },
            nonce: self.nonce,
            claim_id: b(&self.claim_id),
            issued_at: self.issued_at,
            expires_at: self.expires_at,
        }
    }

    /// The crate's preimage, built in the context of `self.contract`.
    fn encode(&self, env: &Env) -> std::vec::Vec<u8> {
        env.ledger().set_network_id(self.network_id);
        let address = contract_address(env, self.contract);
        env.register_at(&address, Host, ());
        env.as_contract(&address, || preimage(env, &self.claim(env)).to_alloc_vec())
    }

    /// The layout of claim-format.md section 2, written out from the spec.
    fn spec(&self) -> std::vec::Vec<u8> {
        let mut address_xdr = hex::decode("0000001200000001").unwrap();
        address_xdr.extend(self.contract);
        let mut m = b"CFCL\x00\x01".to_vec();
        m.extend(self.network_id);
        m.extend(sha(&address_xdr));
        m.extend(self.issuer);
        m.extend(self.claim_type);
        m.extend(self.subject);
        m.extend(self.payload_hash);
        m.push(u8::try_from(self.payload_encoding).unwrap_or(0xff));
        m.push(u8::from(self.unique));
        m.extend(self.nonce.to_be_bytes());
        m.extend(self.claim_id);
        m.extend(self.issued_at.to_be_bytes());
        m.extend(self.expires_at.to_be_bytes());
        m
    }
}

/// Half the draws are near the edges, where byte order and overflow bugs hide.
fn any_u64() -> impl Strategy<Value = u64> {
    prop_oneof![
        any::<u64>(),
        prop::sample::select(vec![
            0,
            1,
            255,
            256,
            1 << 32,
            1 << 63,
            u64::MAX - 1,
            u64::MAX
        ]),
    ]
}

/// Any field values at all, including ones `verify_claim` refuses: the encoder
/// has to be exact for those too.
fn any_raw() -> impl Strategy<Value = Raw> {
    let b = any::<[u8; 32]>;
    (
        (b(), b(), b(), b(), b(), b()),
        prop_oneof![Just(0u32), Just(1), Just(255), Just(256), any::<u32>()],
        (any::<bool>(), any_u64(), b(), any_u64(), any_u64()),
    )
        .prop_map(|(h, payload_encoding, r)| Raw {
            network_id: h.0,
            contract: h.1,
            issuer: h.2,
            claim_type: h.3,
            subject: h.4,
            payload_hash: h.5,
            payload_encoding,
            unique: r.0,
            nonce: r.1,
            claim_id: r.2,
            issued_at: r.3,
            expires_at: r.4,
        })
}

fn check<S: Strategy>(
    cases: u32,
    strategy: S,
    mut test: impl FnMut(S::Value) -> Result<(), TestCaseError>,
) where
    S::Value: std::fmt::Debug,
{
    let config = Config {
        cases,
        failure_persistence: None,
        ..Config::default()
    };
    // `run` takes `Fn`; the environments are recycled through a cell.
    let test = std::cell::RefCell::new(&mut test);
    TestRunner::new(config)
        .run(&strategy, |value| (test.borrow_mut())(value))
        .unwrap_or_else(|e| panic!("{e}"));
}

#[test]
fn every_generated_claim_encodes_as_the_specification_says() {
    let mut env = new_env();
    let mut n = 0;
    check(runs(), any_raw(), |raw| {
        n += 1;
        if n % CLAIMS_PER_ENV == 0 {
            env = new_env();
        }
        let bytes = raw.encode(&env);
        prop_assert_eq!(bytes.len(), 256);
        prop_assert_eq!(hex::encode(bytes), hex::encode(raw.spec()));
        Ok(())
    });
    assert!(n >= runs());
}

/// Each generated claim has one defect, and `verify_claim` must name it.
#[test]
fn malformed_claims_are_refused_with_the_right_error() {
    let issuer = MockIssuer::test(0);
    let defect = 0u8..5;
    // Each case is a full contract call, about ten times the cost of encoding.
    let cases = runs().min(2_000);
    let mut env = new_env();
    let mut n = 0;
    check(
        cases,
        (any_raw(), defect, any_u64()),
        |(mut raw, defect, x)| {
            n += 1;
            if n % CLAIMS_PER_ENV == 0 {
                env = new_env();
            }
            // Start from a well-formed claim.
            raw.issuer = issuer.public_key(&env).to_array();
            raw.payload_encoding &= 1;
            raw.issued_at = 10;
            raw.expires_at = 20;
            raw.nonce = 0;
            if !raw.unique {
                raw.claim_id = [0; 32];
            }
            let mut now = 15;
            let expected = match defect {
                0 => {
                    raw.payload_encoding = u32::try_from(x).unwrap_or(u32::MAX).max(2);
                    AttestError::InvalidReplayFields
                }
                1 => {
                    raw.expires_at = x.min(raw.issued_at);
                    AttestError::InvalidWindow
                }
                2 => {
                    now = x.max(raw.expires_at + 1);
                    AttestError::ClaimExpired
                }
                3 if raw.unique => {
                    raw.nonce = x.max(1);
                    AttestError::InvalidReplayFields
                }
                3 => {
                    raw.claim_id[(x % 32) as usize] = 1;
                    AttestError::InvalidReplayFields
                }
                _ => {
                    raw.issuer[0] ^= 1;
                    AttestError::IssuerNotRegistered
                }
            };
            env.ledger().set_network_id(raw.network_id);
            env.ledger().set_timestamp(now);
            let address = contract_address(&env, raw.contract);
            env.register_at(&address, Host, ());
            let client = HostClient::new(&env, &address);
            client.register_issuer(&issuer.public_key(&env));
            let signature = BytesN::from_array(&env, &[0u8; 64]);
            prop_assert_eq!(
                outcome(client.try_verify(&raw.claim(&env), &signature)),
                Err(Failure::Attest(expected))
            );
            Ok(())
        },
    );
}

/// A signature stops matching when any signed value changes.
#[test]
fn changing_any_field_after_signing_is_refused() {
    let issuer = MockIssuer::test(0);
    let mut env = new_env();
    let mut n = 0;
    check(
        runs().min(1_000),
        (any_raw(), 0u8..6, 0usize..32, 1u8..),
        |(mut raw, field, at, by)| {
            n += 1;
            if n % CLAIMS_PER_ENV == 0 {
                env = new_env();
            }
            raw.issuer = issuer.public_key(&env).to_array();
            raw.payload_encoding &= 1;
            raw.issued_at = 10;
            raw.expires_at = 20;
            raw.nonce = 0;
            if !raw.unique {
                raw.claim_id = [0; 32];
            }
            env.ledger().set_network_id(raw.network_id);
            env.ledger().set_timestamp(15);
            let address = contract_address(&env, raw.contract);
            env.register_at(&address, Host, ());
            let client = HostClient::new(&env, &address);
            client.register_issuer(&issuer.public_key(&env));
            let signature = env.as_contract(&address, || issuer.sign(&env, &raw.claim(&env)));

            let mut changed = raw.clone();
            match field {
                0 => changed.claim_type[at] ^= by,
                1 => changed.subject[at] ^= by,
                2 => changed.payload_hash[at] ^= by,
                3 => changed.payload_encoding ^= 1,
                4 => changed.issued_at -= 1,
                _ => changed.expires_at += 1,
            }
            prop_assert_eq!(
                outcome(client.try_verify(&changed.claim(&env), &signature)),
                Err(Failure::Trap)
            );
            prop_assert_eq!(
                outcome(client.try_verify(&raw.claim(&env), &signature)),
                Ok(())
            );
            Ok(())
        },
    );
}

// ---- shared corpus: rule in packages/test-vectors/src/corpus.mjs ----

fn load(name: &str) -> Value {
    let path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../test-vectors/vectors")
        .join(name);
    let text = std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("{}: {e}", path.display()));
    serde_json::from_str(&text).unwrap()
}

fn corpus_claim(seed: &str, i: usize) -> Raw {
    let h = |name: &str| sha(std::format!("{seed}:{i}:{name}").as_bytes());
    let number = |name: &str| {
        let d = h(name);
        match d[0] % 8 {
            0 => 0,
            1 => 1,
            2 => u64::MAX,
            3 => u64::MAX - 1,
            4 => 1 << 63,
            _ => u64::from_be_bytes(d[8..16].try_into().unwrap()),
        }
    };
    let shape = h("shape");
    let unique = shape[1] & 1 == 1;
    let network = std::format!("Corpus network {}", hex::encode(&h("network")[..4]));
    Raw {
        network_id: sha(network.as_bytes()),
        contract: h("contract"),
        issuer: h("issuer"),
        claim_type: h("claim_type"),
        subject: h("subject"),
        payload_hash: h("payload_hash"),
        payload_encoding: u32::from(shape[0] & 1),
        unique,
        nonce: if unique { 0 } else { number("nonce") },
        claim_id: if unique { h("claim_id") } else { [0; 32] },
        issued_at: number("issued_at"),
        expires_at: number("expires_at"),
    }
}

fn corpus_preimages(seed: &str, count: usize) -> std::vec::Vec<u8> {
    let mut out = std::vec::Vec::with_capacity(count * 256);
    let mut env = new_env();
    for i in 0..count {
        if i % CLAIMS_PER_ENV as usize == 0 {
            env = new_env();
        }
        out.extend(corpus_claim(seed, i).encode(&env));
    }
    out
}

#[test]
fn shared_corpus_matches_the_reference_encoder() {
    let corpus = load("corpus-v1.json");
    let count = corpus["count"].as_u64().unwrap() as usize;
    let chunk = corpus["chunk"].as_u64().unwrap() as usize;
    assert_eq!(count, 10_000);
    // Whole groups only, at least one: the mutation checks ask for fewer claims.
    let count = count.min((runs() as usize).div_ceil(chunk) * chunk);
    let bytes = corpus_preimages(corpus["seed"].as_str().unwrap(), count);
    let digests: std::vec::Vec<Value> = bytes
        .chunks(chunk * 256)
        .map(|group| Value::from(hex::encode(sha(group))))
        .collect();
    assert_eq!(digests.len(), count / chunk);
    assert_eq!(
        digests,
        corpus["chunk_sha256"].as_array().unwrap()[..digests.len()]
    );
}

/// CI gives both languages a fresh seed, then compares the two files byte for
/// byte. Does nothing unless `COREFLOW_CORPUS_OUT` names a file.
#[test]
fn write_the_corpus_of_a_seed_chosen_by_the_caller() {
    if let Ok(path) = std::env::var("COREFLOW_CORPUS_OUT") {
        let seed = std::env::var("COREFLOW_CORPUS_SEED").expect("COREFLOW_CORPUS_SEED");
        std::fs::write(path, corpus_preimages(&seed, 10_000)).unwrap();
    }
}

/// `@coreflow/sdk/rpc` reads these entries from outside the contract, so the
/// keys the crate really writes are pinned here.
#[test]
fn storage_keys_and_claim_argument_match_the_published_layout() {
    let layout = load("storage-v1.json");
    let seed = layout["seed"].as_str().unwrap();
    let cases = layout["cases"].as_array().unwrap();
    assert_eq!(cases.len(), 8);
    for (i, expected) in cases.iter().enumerate() {
        let issuer = MockIssuer::test(0);
        let env = new_env();
        let raw = corpus_claim(seed, i);
        let address = contract_address(&env, raw.contract);
        env.register_at(&address, Host, ());
        let client = HostClient::new(&env, &address);
        let claim = raw.claim(&env);
        assert_eq!(
            hex::encode(claim.clone().to_xdr(&env).to_alloc_vec()),
            expected["claim"].as_str().unwrap()
        );

        // Entries keyed by the corpus claim itself.
        client.register_issuer(&claim.issuer);
        client.force_nonce(&claim.issuer, &claim.claim_type, &claim.subject, &1);
        // A used marker needs an accepted claim, so its issuer is a real key.
        let mut accepted = raw.clone();
        accepted.issuer = issuer.public_key(&env).to_array();
        accepted.unique = true;
        accepted.nonce = 0;
        accepted.issued_at = 0;
        accepted.expires_at = 1;
        let accepted = accepted.claim(&env);
        client.register_issuer(&accepted.issuer);
        let signature = env.as_contract(&address, || issuer.sign(&env, &accepted));
        client.verify(&accepted, &signature);

        let mut keys: std::vec::Vec<String> = env.as_contract(&address, || {
            let all = env.storage().persistent().all();
            all.keys()
                .iter()
                .map(|key| hex::encode(key.to_xdr(&env).to_alloc_vec()))
                .collect()
        });
        let real_issuer = hex::encode(accepted.issuer.to_array());
        let corpus_issuer = hex::encode(raw.issuer);
        let key = |name: &str| expected[name].as_str().unwrap().to_string();
        let mut published = std::vec![
            key("issuer_key"),
            key("issuer_key").replace(&corpus_issuer, &real_issuer),
            key("sequence_key"),
            key("used_key").replace(&corpus_issuer, &real_issuer),
        ];
        keys.sort();
        published.sort();
        assert_eq!(keys, published);
    }
}
