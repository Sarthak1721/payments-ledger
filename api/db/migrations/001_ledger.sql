-- The ledger: who has an account, what was sent, and the lines that prove it.
-- Every amount is a whole number of paise, so ₹500 is 50000.

CREATE TABLE accounts (
  id             uuid        PRIMARY KEY DEFAULT uuidv7(),
  name           text        NOT NULL CHECK (name <> ''),
  balance_paise  bigint      NOT NULL DEFAULT 0,
  -- True only for the Bank account, because money enters the system from there.
  allow_negative boolean     NOT NULL DEFAULT false,
  created_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT balance_not_below_zero CHECK (allow_negative OR balance_paise >= 0)
);

CREATE TABLE transfers (
  id              uuid        PRIMARY KEY DEFAULT uuidv7(),
  from_account_id uuid        NOT NULL REFERENCES accounts,
  to_account_id   uuid        NOT NULL REFERENCES accounts,
  amount_paise    bigint      NOT NULL,
  -- The app sends the same key when it retries, so UNIQUE stops a second payment.
  idempotency_key text        NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT amount_above_zero CHECK (amount_paise > 0),
  CONSTRAINT two_different_accounts CHECK (from_account_id <> to_account_id),
  CONSTRAINT one_transfer_per_key UNIQUE (idempotency_key)
);

-- At least two lines per transfer: minus for the sender, plus for the receiver.
CREATE TABLE ledger_entries (
  id           bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  transfer_id  uuid        NOT NULL REFERENCES transfers,
  account_id   uuid        NOT NULL REFERENCES accounts,
  amount_paise bigint      NOT NULL CHECK (amount_paise <> 0),
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ledger_entries_by_account ON ledger_entries (account_id, id);
CREATE INDEX ledger_entries_by_transfer ON ledger_entries (transfer_id);

-- Rule 1: the lines of a transfer add up to zero.
-- "Deferred" means PostgreSQL checks at COMMIT. After the first line alone, the total is not zero yet.
CREATE FUNCTION check_transfer_adds_up() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  checked_id uuid;
  line_count integer;
  total      bigint;
BEGIN
  IF TG_TABLE_NAME = 'transfers' THEN
    checked_id := NEW.id;
  ELSE
    checked_id := NEW.transfer_id;
  END IF;

  SELECT count(*), coalesce(sum(amount_paise), 0) INTO line_count, total
  FROM ledger_entries
  WHERE transfer_id = checked_id;

  IF line_count < 2 OR total <> 0 THEN
    RAISE EXCEPTION 'A transfer needs at least 2 lines that add up to zero. This one has % adding up to % paise.',
      line_count, total
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER transfer_has_its_lines
  AFTER INSERT ON transfers
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION check_transfer_adds_up();

CREATE CONSTRAINT TRIGGER lines_add_up_to_zero
  AFTER INSERT ON ledger_entries
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION check_transfer_adds_up();

-- Rule 2: history is never rewritten. A mistake is fixed by a new transfer in the other direction.
CREATE FUNCTION refuse_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Money records cannot be changed or deleted. Add a new transfer that reverses this one.';
END;
$$;

CREATE TRIGGER ledger_entries_are_permanent
  BEFORE UPDATE OR DELETE ON ledger_entries
  FOR EACH ROW EXECUTE FUNCTION refuse_change();

CREATE TRIGGER transfers_are_permanent
  BEFORE DELETE OR UPDATE OF from_account_id, to_account_id, amount_paise, idempotency_key ON transfers
  FOR EACH ROW EXECUTE FUNCTION refuse_change();
