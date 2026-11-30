# GPCS-Web

The web frontend for GPCS.

The [research assistant guide](docs/research-assistant.md) covers conversations, copying Markdown, and the floating panel.

## AI-assisted development

Some frontend code and tests were written with AI assistance.

## License

The project is licensed under the [MIT License](./LICENSE).

## Project Setup

```sh
npm install
```

### Compile and Hot-Reload for Development

```sh
npm run dev
```

### Compile and Minify for Production

```sh
npm run build
```

## Selected part exports

Related-data exports use the paired Core and API to prepare the chosen Parts
and scope. The preview and ZIP share the prepared data and manifest. The ZIP
retains the CSV, JSON, and FASTA files. Manifest schema 6 adds the dataset
and index versions, expected object IDs and counts, and per-record provenance.
The manifest reports relationship coverage and the availability of the
expected contents. The client checks the current dataset version before
reusing the prepared result, generating an archive, and downloading it.
