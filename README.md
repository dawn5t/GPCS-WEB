# GPCS-Web

The web frontend for GPCS.

科研助手的会话、Markdown复制与悬浮窗口操作见[使用说明](docs/research-assistant.md)。

## License

The project is licensed under the [GNU GPLv3](./LICENSE). 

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
