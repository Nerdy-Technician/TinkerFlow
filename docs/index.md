---
layout: home

hero:
  name: TinkerFlow
  text: Automate the apps you already run
  tagline: Self-hosted workflow automation for homelabs and MSPs. Point it at any app with an OpenAPI spec, and every API call becomes a step.
  image:
    src: /brand/icon.svg
    alt: TinkerFlow
  actions:
    - theme: brand
      text: Get started
      link: /guide/getting-started
    - theme: alt
      text: What is TinkerFlow?
      link: /guide/introduction
    - theme: alt
      text: GitHub
      link: https://github.com/Nerdy-Technician/TinkerFlow

features:
  - icon: 🔌
    title: Your apps, not a fixed list
    details: Install from the built-in store of 70+ self-hosted apps and curated packs, upload a spec, or let TinkerFlow find the spec on your server.
  - icon: 🧩
    title: A visual editor
    details: Drag apps and steps onto a canvas, link them on success or failure, test one step at a time, and replay any past run in Debug.
  - icon: 🏢
    title: Built for MSPs
    details: Run a workflow once per customer with their own credentials and variables, and limit staff to the customers they look after.
  - icon: 🛰️
    title: Runs where the apps are
    details: Put a worker inside a customer's network and send their workflows to it. Nothing has to be exposed to the internet.
  - icon: 🔐
    title: Secure by default
    details: Encrypted credentials, sandboxed code, secrets masked in every log, two-factor sign-in, LDAP and OIDC, and an audit log.
  - icon: 🐳
    title: One compose file
    details: Postgres, the web app and a worker, from images published on GitHub. Up in a minute on any machine with Docker.
---

::: warning Early development
TinkerFlow isn't ready for production yet. Expect breaking changes between versions. Try it on a test machine and [report what breaks](https://github.com/Nerdy-Technician/TinkerFlow/issues).
:::
