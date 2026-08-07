# Bloom – Software Engineering Interview Case

Welcome to the Bloom engineering interview! This case is designed to take about 20–30 minutes of actual coding which we will do during the interview. We share the code so you can familiarize yourself with it beforehand and prepare the setup so we can start coding right away.

## The context

Bloom runs a flower shop. Every flower in our system travels through a lifecycle:

```
InStorage  →  OnShelf  →  Sold
```

1. **InStorage** — the flower arrives from a farm and is registered in our system
2. **OnShelf** — the flower is moved to the display shelf, ready for customers
3. **Sold** — a customer buys the flower

The backend already implements steps 1 and 2. The task during the interview is to implement step 3.

## Your assignment

Implement the ability to **sell a flower**.

## Setup

Requirements
- node v22
- pnpm v9

Note: ideally your IDE is setup so we can run individual tests and see the results in the IDE (vitest).


```sh
# Typecheck + lint
pnpm check

# Run all tests
pnpm test:unit

# Run a single test file
pnpm test:unit -- --reporter=verbose src/modules/flower-management/handlers/sell-flower.spec.ts
```
