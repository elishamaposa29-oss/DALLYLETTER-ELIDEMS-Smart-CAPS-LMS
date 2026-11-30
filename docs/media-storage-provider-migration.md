# Media storage provider migration safety

Dallyletter supports independently configured R2 and S3-compatible providers. Changing `MEDIA_STORAGE_PROVIDER` changes write/read preference only; it does not migrate existing objects or authorize removal of the previous provider's credentials.

## Required migration procedure

1. Configure credentials for both the current provider and the destination provider. Do not remove or rotate away the old credentials.
2. Set `MEDIA_STORAGE_REQUIRED_PROVIDERS` to the comma-separated provider names that may still contain existing objects. Accepted names are `r2`, `s3`, and `s3-compatible`. Example: `MEDIA_STORAGE_REQUIRED_PROVIDERS=r2,s3`.
3. Change `MEDIA_STORAGE_PROVIDER` to the destination preference. Reads and deletes continue trying every configured provider; new uploads prefer the selected provider and fail over to the other configured provider.
4. Copy or migrate existing objects, preserving storage keys. Verify each destination copy by reading it back and checking byte count and SHA-256 against the authoritative object metadata.
5. Keep both providers in `MEDIA_STORAGE_REQUIRED_PROVIDERS` and keep both credentials until the migration inventory proves every legacy object is accessible on the destination.
6. Only after verification, remove the retired provider from `MEDIA_STORAGE_REQUIRED_PROVIDERS`, then remove its credentials in a separate controlled change.

If a provider listed in `MEDIA_STORAGE_REQUIRED_PROVIDERS` is not fully configured, media provider resolution throws `MEDIA_STORAGE_MIGRATION_BLOCKED`. This is intentional fail-closed behavior; restore the missing credentials rather than bypassing the guard.

## Fallback and limits

- If no object provider is configured, the existing PostgreSQL chunk storage path remains available for files up to 20 MiB.
- If configured providers are temporarily unavailable, eligible small uploads may use PostgreSQL chunks; reads try configured providers and then the PostgreSQL copy.
- Files larger than 20 MiB require a functioning object provider. The service must not silently write them to ephemeral local disk.
- Provider credential retention does not itself copy data. A preference switch is not a migration-completion signal.
- Keep existing upload-ticket validation, single quota reservation, resumable multipart flow and account authorization unchanged.
