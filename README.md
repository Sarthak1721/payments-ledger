# Payments ledger

[![Tests](https://github.com/Sarthak1721/payments-ledger/actions/workflows/tests.yml/badge.svg)](https://github.com/Sarthak1721/payments-ledger/actions/workflows/tests.yml)

The backend of a payments app, built around a double-entry ledger: every payment is saved as a minus line and a plus line that add up to zero. The goal is that money is never lost, doubled or moved without a record, even when a request is repeated or hundreds arrive at once.

It uses made-up accounts and fake money.

> **Status:** in progress. You can send money through the API, and a repeated request pays only once. Handling many transfers at the same time comes next.

## Roadmap

Each part is one pull request.

- [x] **1A** Tables, rules and the API base (Node.js, TypeScript, Express, PostgreSQL)
- [x] **1B** Sending money, with safe retries
- [ ] **2A** Locking, tested with 500 transfers at once
- [ ] **2B** Holds and refunds
- [ ] **2C** Live balance screen (React)
- [ ] **3A** Fraud score (Python, scikit-learn, Redis)
- [ ] **3B** Review queue for flagged payments
- [ ] **4A** Webhooks through a queue (BullMQ on Redis)
- [ ] **4B** Matching against a bank statement
- [ ] **5** Hosting and a live demo

## Run it

You need Docker Desktop and Node.js 24 or newer.

```bash
docker compose up -d --wait   # PostgreSQL on port 5434
cd api
npm install
cp .env.example .env
npm run db:migrate            # create the tables
npm run db:seed               # replace all data with Bank, Asha, Ravi and two transfers
npm test                      # uses a separate database
npm run dev
```

The API runs at <http://localhost:4100>.

If you see `ECONNREFUSED 127.0.0.1:5434`, PostgreSQL isn't running. Start Docker Desktop, then run `docker compose up -d --wait` again.

## API

| Method and path     | Purpose                                                                   |
| ------------------- | ------------------------------------------------------------------------- |
| `GET /health`       | Is the API connected to PostgreSQL?                                       |
| `GET /accounts`     | Every account and its balance                                             |
| `POST /accounts`    | Open an account, which starts at zero                                     |
| `POST /transfers`   | Send money. Needs an `Idempotency-Key` header, so a retry can't pay twice |
| `GET /ledger/check` | Proof that every balance matches its lines and nothing is missing         |

`POST /transfers` answers with:

| Status | Meaning                                                                               |
| ------ | ------------------------------------------------------------------------------------- |
| 201    | The money moved now                                                                   |
| 200    | A repeat of an earlier request. This is that first transfer, and no money moved again |
| 400    | The key or a detail is missing or wrong                                               |
| 404    | One of the accounts doesn't exist                                                     |
| 409    | The sender doesn't have enough money                                                  |
| 422    | The key was already used for a different payment                                      |

## Tables

| Table            | One row is                                                                   |
| ---------------- | ---------------------------------------------------------------------------- |
| `accounts`       | Someone's wallet and its balance. The Bank is where money enters the system. |
| `transfers`      | One payment: who sent it, who gets it, how much, and its idempotency key     |
| `ledger_entries` | One line of a payment: minus for the sender, plus for the receiver           |

## Rules that PostgreSQL enforces

| Rule                                                     | How                             |
| -------------------------------------------------------- | ------------------------------- |
| The lines of a transfer add up to zero                   | A trigger that runs at `COMMIT` |
| A customer can't go below zero                           | `CHECK`                         |
| One idempotency key means one transfer                   | `UNIQUE`                        |
| Saved lines and transfers can't be changed or deleted    | A trigger                       |
| The amount is above zero, between two different accounts | `CHECK`                         |

The tests try to break each rule with plain SQL, the way a bug in the API could.

## Design decisions

| Decision                                           | Reason                                                                          | Trade-off                                                |
| -------------------------------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Keep the money rules in PostgreSQL                 | A bug in the API can't break them                                               | Changing a rule needs a database migration               |
| Save each balance as well as the lines             | Reading a balance takes one row, not a sum over all history                     | The two could disagree, so `/ledger/check` compares them |
| Store whole paise, so ₹500 is `50000`              | JavaScript can't store 0.1 exactly, and small errors add up                     | Every screen has to convert to rupees                    |
| Let PostgreSQL pick the winner, with `ON CONFLICT` | Copies that arrive together would all pass a check that looks for the key first | A repeat has to wait until the first request finishes    |
| A failed payment leaves nothing behind             | The same request can work later, once there is money                            | Failed attempts aren't recorded                          |

## Folders

```
docker-compose.yml     PostgreSQL
api/db/                SQL: the tables and the sample data
api/src/accounts/      routes read the request, the service runs the SQL
api/src/transfers/     sending money, with safe retries
api/src/ledger/        the check that no money was lost or invented
api/test/              tests for the rules and the API
```
