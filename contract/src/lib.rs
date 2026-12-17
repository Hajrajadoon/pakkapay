#![no_std]
//! PakkaPay Ledger: an on-chain registry of verified payment receipts.
//!
//! The PakkaPay counter confirms a sale by checking the Stellar network. After it
//! does, the registrar records the receipt here. The contract then guarantees, for
//! everyone to verify:
//!   * an order can be recorded only once, and
//!   * a payment (transaction hash) can back only one order.
//! So a receipt can never be replayed for a second sale, and the record cannot be
//! edited later.

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, Address, BytesN, Env,
    String, Symbol,
};

/// Roughly 30 days of ledgers (5 seconds each). Records are kept alive at least this long.
const TTL_THRESHOLD: u32 = 518_400;
/// Roughly 60 days of ledgers.
const TTL_EXTEND_TO: u32 = 1_036_800;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// This order already has a recorded receipt.
    OrderAlreadyRecorded = 1,
    /// This payment (transaction hash) was already used for another order.
    PaymentAlreadyUsed = 2,
    /// The amount must be greater than zero.
    InvalidAmount = 3,
    /// The order ID must not be empty.
    EmptyOrderId = 4,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Receipt {
    pub order_id: String,
    pub tx_hash: BytesN<32>,
    /// Amount in stroops (1 XLM = 10,000,000 stroops).
    pub amount: i128,
    /// Asset code, for example XLM or USDC.
    pub asset: Symbol,
    /// Ledger timestamp (seconds) when the receipt was recorded.
    pub recorded_at: u64,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Admin,
    Count,
    Order(String),
    Tx(BytesN<32>),
}

#[contractevent]
pub struct PaymentRecorded {
    #[topic]
    pub order_id: String,
    pub tx_hash: BytesN<32>,
    pub amount: i128,
}

#[contract]
pub struct PakkaLedger;

#[contractimpl]
impl PakkaLedger {
    /// Runs once when the contract is deployed. `admin` is the registrar who may record receipts.
    pub fn __constructor(env: Env, admin: Address) {
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::Count, &0u32);
    }

    /// Records a verified payment for an order. Only the registrar can call this.
    pub fn record_payment(
        env: Env,
        order_id: String,
        tx_hash: BytesN<32>,
        amount: i128,
        asset: Symbol,
    ) -> Result<Receipt, Error> {
        let admin: Address = env.storage().instance().get(&DataKey::Admin).unwrap();
        admin.require_auth();

        if order_id.len() == 0 {
            return Err(Error::EmptyOrderId);
        }
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }

        let order_key = DataKey::Order(order_id.clone());
        let tx_key = DataKey::Tx(tx_hash.clone());
        if env.storage().persistent().has(&order_key) {
            return Err(Error::OrderAlreadyRecorded);
        }
        if env.storage().persistent().has(&tx_key) {
            return Err(Error::PaymentAlreadyUsed);
        }

        let receipt = Receipt {
            order_id: order_id.clone(),
            tx_hash: tx_hash.clone(),
            amount,
            asset,
            recorded_at: env.ledger().timestamp(),
        };

        env.storage().persistent().set(&order_key, &receipt);
        env.storage().persistent().set(&tx_key, &order_id);
        env.storage()
            .persistent()
            .extend_ttl(&order_key, TTL_THRESHOLD, TTL_EXTEND_TO);
        env.storage()
            .persistent()
            .extend_ttl(&tx_key, TTL_THRESHOLD, TTL_EXTEND_TO);

        let count: u32 = env.storage().instance().get(&DataKey::Count).unwrap_or(0);
        env.storage().instance().set(&DataKey::Count, &(count + 1));
        env.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);

        PaymentRecorded {
            order_id,
            tx_hash,
            amount,
        }
        .publish(&env);

        Ok(receipt)
    }

    /// The receipt recorded for an order, if any.
    pub fn get_receipt(env: Env, order_id: String) -> Option<Receipt> {
        env.storage().persistent().get(&DataKey::Order(order_id))
    }

    /// Which order a payment (transaction hash) was used for, if any.
    pub fn order_for_tx(env: Env, tx_hash: BytesN<32>) -> Option<String> {
        env.storage().persistent().get(&DataKey::Tx(tx_hash))
    }

    /// Whether a payment (transaction hash) has already been used.
    pub fn is_tx_used(env: Env, tx_hash: BytesN<32>) -> bool {
        env.storage().persistent().has(&DataKey::Tx(tx_hash))
    }

    /// How many receipts have been recorded.
    pub fn total_recorded(env: Env) -> u32 {
        env.storage().instance().get(&DataKey::Count).unwrap_or(0)
    }

    /// The registrar address.
    pub fn admin(env: Env) -> Address {
        env.storage().instance().get(&DataKey::Admin).unwrap()
    }
}

#[cfg(test)]
mod test;
