# ADR-009: Numbered database changes

**Status:** accepted and live since January 2027 (Testnet).

## Context

Database changes need to run once, in order, and never by surprise.

## Decision

- Each change has a number and a checksum in `platform_schema_migrations`. It applies completely or not at all, and one server at a time.
- A change that already ran can never be edited. The server refuses to start if one was.
- Changes only add things, so older code keeps working. They apply when the server first uses the database, or with `npm --prefix api run db:migrate`.

## Alternatives

Running them during the build would let a preview change the production database.

## Undo

Redeploy the previous version and leave the additions in place.
