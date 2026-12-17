#![cfg(test)]
use super::*;
use soroban_sdk::{
    symbol_short,
    testutils::{Address as _, Events as _, Ledger as _},
    Address, BytesN, Env, String,
};

fn setup() -> (Env, PakkaLedgerClient<'static>, Address) {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let id = env.register(PakkaLedger, (&admin,));
    let client = PakkaLedgerClient::new(&env, &id);
    (env, client, admin)
}

fn hash(env: &Env, n: u8) -> BytesN<32> {
    BytesN::from_array(env, &[n; 32])
}

#[test]
fn constructor_sets_admin_and_zero_count() {
    let (_env, client, admin) = setup();
    assert_eq!(client.admin(), admin);
    assert_eq!(client.total_recorded(), 0);
}

#[test]
fn records_a_payment_and_reads_it_back() {
    let (env, client, _admin) = setup();
    env.ledger().set_timestamp(1_765_000_000);
    let order = String::from_str(&env, "PKP-D433A211");

    let receipt = client.record_payment(&order, &hash(&env, 1), &50_000_000, &symbol_short!("XLM"));
    assert_eq!(receipt.amount, 50_000_000);
    assert_eq!(receipt.recorded_at, 1_765_000_000);

    assert_eq!(client.get_receipt(&order), Some(receipt));
    assert_eq!(client.order_for_tx(&hash(&env, 1)), Some(order));
    assert!(client.is_tx_used(&hash(&env, 1)));
    assert_eq!(client.total_recorded(), 1);
}

#[test]
fn unknown_order_and_tx_return_nothing() {
    let (env, client, _admin) = setup();
    assert_eq!(client.get_receipt(&String::from_str(&env, "PKP-NOPE0000")), None);
    assert_eq!(client.order_for_tx(&hash(&env, 9)), None);
    assert!(!client.is_tx_used(&hash(&env, 9)));
}

#[test]
fn same_order_cannot_be_recorded_twice() {
    let (env, client, _admin) = setup();
    let order = String::from_str(&env, "PKP-AAAA0001");
    client.record_payment(&order, &hash(&env, 1), &10, &symbol_short!("XLM"));
    let again = client.try_record_payment(&order, &hash(&env, 2), &10, &symbol_short!("XLM"));
    assert_eq!(again, Err(Ok(Error::OrderAlreadyRecorded)));
    assert_eq!(client.total_recorded(), 1);
}

#[test]
fn same_payment_cannot_back_two_orders() {
    let (env, client, _admin) = setup();
    client.record_payment(&String::from_str(&env, "PKP-AAAA0001"), &hash(&env, 1), &10, &symbol_short!("XLM"));
    let replay = client.try_record_payment(
        &String::from_str(&env, "PKP-AAAA0002"),
        &hash(&env, 1),
        &10,
        &symbol_short!("XLM"),
    );
    assert_eq!(replay, Err(Ok(Error::PaymentAlreadyUsed)));
    assert_eq!(client.get_receipt(&String::from_str(&env, "PKP-AAAA0002")), None);
}

#[test]
fn rejects_zero_negative_and_empty() {
    let (env, client, _admin) = setup();
    let order = String::from_str(&env, "PKP-AAAA0003");
    assert_eq!(
        client.try_record_payment(&order, &hash(&env, 3), &0, &symbol_short!("XLM")),
        Err(Ok(Error::InvalidAmount))
    );
    assert_eq!(
        client.try_record_payment(&order, &hash(&env, 3), &-5, &symbol_short!("XLM")),
        Err(Ok(Error::InvalidAmount))
    );
    assert_eq!(
        client.try_record_payment(&String::from_str(&env, ""), &hash(&env, 3), &5, &symbol_short!("XLM")),
        Err(Ok(Error::EmptyOrderId))
    );
    assert_eq!(client.total_recorded(), 0);
}

#[test]
fn counts_several_distinct_receipts() {
    let (env, client, _admin) = setup();
    client.record_payment(&String::from_str(&env, "PKP-AAAA0001"), &hash(&env, 1), &10, &symbol_short!("XLM"));
    client.record_payment(&String::from_str(&env, "PKP-AAAA0002"), &hash(&env, 2), &20, &symbol_short!("USDC"));
    assert_eq!(client.total_recorded(), 2);
}

#[test]
fn recording_emits_an_event() {
    let (env, client, _admin) = setup();
    client.record_payment(&String::from_str(&env, "PKP-AAAA0001"), &hash(&env, 1), &10, &symbol_short!("XLM"));
    assert_eq!(env.events().all().events().len(), 1);
}

#[test]
#[should_panic]
fn only_the_registrar_can_record() {
    // No mock_all_auths here: the call has no registrar signature, so it must fail.
    let env = Env::default();
    let admin = Address::generate(&env);
    let id = env.register(PakkaLedger, (&admin,));
    let client = PakkaLedgerClient::new(&env, &id);
    client.record_payment(&String::from_str(&env, "PKP-AAAA0001"), &hash(&env, 1), &10, &symbol_short!("XLM"));
}
