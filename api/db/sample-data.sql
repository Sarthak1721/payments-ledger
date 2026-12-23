-- Sample data, with two transfers written out by hand.
-- sendMoney in src/transfers does the same steps for real payments.
-- Running this file replaces everything in the database it runs on.

BEGIN;

TRUNCATE accounts, transfers, ledger_entries;

INSERT INTO accounts (id, name, allow_negative) VALUES
  ('11111111-1111-4111-8111-111111111111', 'Bank', true),
  ('22222222-2222-4222-8222-222222222222', 'Asha', false),
  ('33333333-3333-4333-8333-333333333333', 'Ravi', false);

-- Transfer 1: Asha adds ₹1,000 from the Bank.
INSERT INTO transfers (id, from_account_id, to_account_id, amount_paise, idempotency_key) VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   '11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', 100000, 'sample-1');

INSERT INTO ledger_entries (transfer_id, account_id, amount_paise) VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', -100000),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '22222222-2222-4222-8222-222222222222',  100000);

UPDATE accounts SET balance_paise = balance_paise - 100000 WHERE name = 'Bank';
UPDATE accounts SET balance_paise = balance_paise + 100000 WHERE name = 'Asha';

-- Transfer 2: Asha sends Ravi ₹500.
INSERT INTO transfers (id, from_account_id, to_account_id, amount_paise, idempotency_key) VALUES
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
   '22222222-2222-4222-8222-222222222222', '33333333-3333-4333-8333-333333333333', 50000, 'sample-2');

INSERT INTO ledger_entries (transfer_id, account_id, amount_paise) VALUES
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '22222222-2222-4222-8222-222222222222', -50000),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '33333333-3333-4333-8333-333333333333',  50000);

UPDATE accounts SET balance_paise = balance_paise - 50000 WHERE name = 'Asha';
UPDATE accounts SET balance_paise = balance_paise + 50000 WHERE name = 'Ravi';

COMMIT;
