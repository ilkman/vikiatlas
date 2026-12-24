# Contributing to VikiAtlas

Türkçe ve İngilizce katkılarınızı bekliyoruz. [Kurulum](README.md) sonrasında bir kanıt bağlantısını doğrulayabilir, erişilebilirliği sınayabilir veya belgeleri iyileştirebilirsiniz. [Destek](SUPPORT.md) ve [özel güvenlik bildirimi](SECURITY.md) için ayrı yollar var.

## Start small

Use Turkish or English. Follow the [code of conduct](CODE_OF_CONDUCT.md). Check [existing issues](https://github.com/ilkman/vikiatlas/issues) and [pull requests](https://github.com/ilkman/vikiatlas/pulls) before starting. Discuss large architectural, data or privacy changes first. A documentation fix, a keyboard test or an independently checked [evidence example](docs/DISCOVERY.md) is a useful first contribution.

1. Fork the repository, create a focused branch from current `main` and follow the [development guide](docs/DEVELOPMENT.md). For a report only, use [support](SUPPORT.md).
2. Preserve read-only behavior, Turkish titles and matching Turkish and English UI keys. Use small offline fixtures and a regression test for behavior changes. Cite the wiki, revision, retrieval time and method for observations. Describe missing or ambiguous evidence. Keep editing and policy decisions on Wikipedia.
3. Run the [checks](docs/DEVELOPMENT.md#checks). For UI changes test keyboard, text alternatives, both themes, reduced motion and narrow screens. Explain any untested area. No public API load tests.
4. Update both READMEs when applicable, [changelog](CHANGELOG.md), technical docs and [notices](frontend/public/THIRD_PARTY.md). Submit only work you can share under the [project license](LICENSE). Keep third-party rights, attribution and change notices intact.
5. Inspect `git status --short`, `git diff --cached --stat` and the complete staged diff locally. Check both effective Git identities privately, including environment overrides. Use a [GitHub no-reply address](https://docs.github.com/en/account-and-profile/how-tos/email-preferences/setting-your-commit-email-address) if desired. Never paste identity output, tokens, private keys or unfiltered logs into a report. Scan before committing. Review images visually and inspect metadata.
6. Use descriptive commits. Open a PR against `main` describing the user impact, evidence, tests, limitations and any permission, dependency or privacy changes. Link the relevant issue. Check the rendered preview and CI. A maintainer can ask for revisions.

## Dependency and automation changes

Keep exact pins and matching lockfiles. Review transitive, license, platform and bundle changes. Dependabot proposes grouped patch and minor version updates monthly, with one open version PR per ecosystem. Review major upgrades separately. Keep workflows read-only, pin actions to full commits and verify binary checksums. Inspect script changes before running them. Never put trusted credentials into a contributor build. Changes to privacy, authorization or evidence semantics require independent review. Hosting and outreach require separate authorization.
