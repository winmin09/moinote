# GitHub Pages

The GitHub Actions workflow in `.github/workflows/deploy-pages.yml` builds and deploys the static app whenever `main` changes.

Default URL: `https://winmin09.github.io/moinote/`

A custom domain can be connected from the repository's Settings > Pages > Custom domain. The owner must add the DNS records requested by GitHub, usually a CNAME from the chosen subdomain to `winmin09.github.io`. The custom domain is user-owned; GitHub does not provide a free non-GitHub domain name automatically.
