# Security policy

**Güvenlik açığı veya özel veri sızıntısı mı buldunuz?** [GitHub üzerinden özel olarak bildirin](https://github.com/ilkman/vikiatlas/security/advisories/new). Herkese açık bir konu ya da çekme isteği açmayın. Örnekleri kişisel bilgilerden ve gizli değerlerden arındırın.

## Report privately

Sign in to GitHub and use [Report a vulnerability](https://github.com/ilkman/vikiatlas/security/advisories/new) in the repository’s **Security** tab. Turkish and English reports are welcome. This channel reaches repository maintainers with access to vulnerability reports. GitHub processes the submission. Do not post details in public issues, pull requests, comments or workflow logs.

- Describe the affected revision or version, component, impact and minimal steps using synthetic input. Include the relevant route without real user queries. Say which behavior you expected.
- Replace credentials, private URLs, personal data and suppressed wiki content with placeholders. Never attach a working secret. If you control an exposed credential, revoke or rotate it immediately. Deleting a file cannot invalidate a credential.
- Test only on an isolated local instance with mocks. Avoid requests against other people’s systems, traffic bursts to Wikimedia and edits to Wikipedia. Report Wikimedia platform issues through [Wikimedia’s security process](https://www.mediawiki.org/wiki/Reporting_security_bugs).

## Scope and handling

The current development line on `main` is the maintenance target. Include the PR number for unreleased changes. There are no separately maintained release branches or guaranteed response times.

Maintainers should limit access to the report, confirm the issue locally, contain exposure, add regression coverage and coordinate a fix and disclosure with the reporter. Before publishing, check commits, generated output, issue text and logs for sensitive material. Follow [GitHub’s removal guidance](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository) if necessary. A history change cannot recall existing copies.

See [privacy](PRIVACY.md) for data flow and [support](SUPPORT.md) for ordinary bugs.
