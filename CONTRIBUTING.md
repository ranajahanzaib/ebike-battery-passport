# Contributing

Contributions are welcome through pull requests.

## Development

Follow the [local development guide](README.md#local-development) to install dependencies and run the application.

Run the following checks before submitting a change.

```sh
pnpm test
pnpm build
```

Add tests for changes to validation, authorization, serialization, and user workflows. Use fictional data in fixtures and avoid including credentials or private documents in commits, issues, and screenshots.

## Pull requests

Describe the problem, the change, and the verification performed. Use a descriptive Conventional Commit title, such as `fix: validate import dates`.

Report ordinary bugs and feature requests through GitHub issues. For vulnerabilities, follow the [security policy](.github/SECURITY.md). Participation is covered by the [Code of Conduct](CODE_OF_CONDUCT.md).
