//! When this crate tops up the storage rent of its entries.
//!
//! Every write extends an issuer, nonce or used-claim entry to 90 days once the
//! rent it has left is at or below a threshold. The default threshold is 30
//! days. A higher one keeps entries live through longer quiet periods, and a
//! lower one pays for extensions less often.
//!
//! Rent is never an expiry. Claims expire by their signed `expires_at`, and an
//! entry whose rent lapses is archived with its value, never read as absent.
//!
//! **This module never authorizes**, like [`crate::registry`]. The host
//! contract MUST authorize the caller before calling [`set_threshold`].

use soroban_sdk::Env;

use crate::storage::{StorageKey, PERSISTENT_TTL_EXTEND};

/// Ledgers in a day, at the network's target of one every 5 seconds.
pub const DAY: u32 = 17_280;

/// Threshold used until the host chooses another.
pub const DEFAULT_THRESHOLD: u32 = 30 * DAY;

/// Lowest threshold allowed. Testnet starts a new entry with 7 days of rent, and
/// an entry with more rent than the threshold is not extended, so a lower value
/// would let new entries be archived after a week.
pub const MIN_THRESHOLD: u32 = 8 * DAY;

/// Highest threshold allowed: the 90 days that entries are extended to. The
/// network refuses an extension whose threshold is above its target, so a higher
/// value would make every claim fail.
pub const MAX_THRESHOLD: u32 = PERSISTENT_TTL_EXTEND;

/// The threshold is outside [`MIN_THRESHOLD`] to [`MAX_THRESHOLD`].
///
/// Not a contract error: a host that exposes the setting maps it to one of its
/// own codes.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct InvalidThreshold;

/// Choose the threshold, in ledgers, for every later write. Entries already
/// stored keep their rent until they are next written.
///
/// The host must authorize the caller before calling this (see module docs).
/// The choice is kept in instance storage, which the host keeps alive.
///
/// # Errors
/// [`InvalidThreshold`] if `ledgers` is out of range. Nothing changes.
pub fn set_threshold(env: &Env, ledgers: u32) -> Result<(), InvalidThreshold> {
    // check:rent-minimum begin
    if ledgers < MIN_THRESHOLD {
        return Err(InvalidThreshold);
    }
    // check:rent-minimum end
    // check:rent-maximum begin
    if ledgers > MAX_THRESHOLD {
        return Err(InvalidThreshold);
    }
    // check:rent-maximum end
    env.storage().instance().set(&StorageKey::CfaRent, &ledgers);
    Ok(())
}

/// The threshold in use, in ledgers.
pub fn threshold(env: &Env) -> u32 {
    env.storage()
        .instance()
        .get(&StorageKey::CfaRent)
        .unwrap_or(DEFAULT_THRESHOLD)
}
