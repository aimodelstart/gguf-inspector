# GGUF Inspector

A read-only, offline preflight for GGUF v3 model downloads. Give it the files you actually have. It correlates machine-written shard fields with conventional numbered filenames and reports missing parts, duplicates, contradictory counts, suspicious header differences, and selected metadata. It does not run models or validate tensor bytes.

## Use it

- **Browser:** open `index.html` from this directory. Choose local GGUF files or click **Try the synthetic pair**. Keep `inspector.js`, `samples.js`, and `browser.js` next to it. On a hosted copy, all model file inspection is client-side. No backend or network APIs are used by the application.
- **Local browser fallback:** if your browser restricts local files, run `python3 -m http.server 8080 --bind 127.0.0.1` from this directory, then open `http://127.0.0.1:8080/`. This keeps the preview on your own computer.
- **CLI:** requires Node.js 22 or later: `node cli.mjs /path/to/model-00001-of-00002.gguf /path/to/model-00002-of-00002.gguf`. It prints JSON to stdout. Exit status 1 means at least one unreadable/inconsistent/incomplete result; 2 is invalid invocation. Status 0 means only that the limited checks passed. Give the tool explicit local file paths, not links, directories, pipes or URLs.

`split.no` is zero-based; the conventional filename part number is one-based. The tool checks both, reads little- and big-endian GGUF v3, and recognizes the zero split-count marker emitted by llama.cpp's merge tool. Multiple sets with different filename stems are grouped separately. A renamed split set without the numbered pattern is not guessed. A model sharing a name and header with a wrong or corrupt shard can still pass. Unknown tensor types are not interpreted, offsets are checked only for alignment and start-in-file, and no tensor byte length, checksum, inference readiness, license or hardware requirements are inferred.

### Privacy and limits

The app reads at most 8 MiB of each input and 64 MiB in a batch, with at most 32 inputs. A prefix may include early tensor bytes; the app does not decode or display them. Large tokenizer/header blocks can hit a limit; that is not evidence of a broken model. The table does not display arbitrary string metadata, skipped values, tensor names, or directory paths. Selected filenames and a restricted architecture token can still reveal project or user information. Treat outputs as local unless you choose to share them.

### Reproduce a limit: header agreement is not a file checksum

Generate the synthetic fixtures and run the regression test (Python 3 and Node.js 22+):

```sh
python3 fixtures.py
node test.mjs
```

The test makes temporary copies of the two toy shards, then changes only the final synthetic float in the second shard from 0.0 to 1.0. The two files have the same name, length and header, but different SHA-256 digests. Both pairs produce the same CLI result: `headers agree`, no missing shards or warnings. This is expected; the inspector does not validate tensor contents. The test removes its temporary copies and does not change the original fixtures or use real model files.

For an actual download, compare each exact file with trusted publisher checksums when available. Calculating a local digest alone establishes neither correctness nor provenance. A matching header is not a promise that a model will load or run.

### Scope: inspection tools and a practical guide

| Resource | What it covers | How it compares or complements GGUF Inspector |
| --- | --- | --- |
| [llama.cpp gguf-py](https://github.com/ggml-org/llama.cpp/tree/18e1bd7e513971330432b4d0f5b217cf5237dbc1/gguf-py) and [gguf-split](https://github.com/ggml-org/llama.cpp/tree/18e1bd7e513971330432b4d0f5b217cf5237dbc1/tools/gguf-split) | Reference-adjacent Python tooling and a native split/merge utility. | Focus on a dry, read-only checklist before invoking split/merge or installing Python/native tooling. Never writes or reassembles a model. |
| [Hugging Face JavaScript GGUF parser](https://github.com/huggingface/huggingface.js/tree/main/packages/gguf) | JavaScript parsing documented for remotely hosted GGUF files, including their metadata and tensor info. | Browser chooser for local files, deliberately no URL input/fetch path, restricted metadata display, and numbered-set diagnostics. |
| [GPUStack gguf-parser-go](https://github.com/gpustack/gguf-parser-go) | Rich review plus memory and speed estimates, as documented by the project. | No estimation or runner assertions. Uses the same limited parser in an offline CLI and a static browser tool. |
| **AI Model Start practical guide:** [Load split GGUF files in llama.cpp](https://aimodelstart.com/en/guides/llama-cpp-load-split-gguf/) | Explains which shard to open and where the others belong. | Use it when the selected headers agree but llama.cpp still will not load the set. It is a troubleshooting guide, not an inspector; AI Model Start maintains both resources. |

This is a difference in workflow and scope, not a feature-exhaustive superiority claim.

Specification: [pinned GGUF v3 format](https://github.com/ggml-org/ggml/blob/1b7fc2e968acd728a254926a97e673ce375e0942/docs/gguf.md#specification). Convention: [pinned llama.cpp split writer](https://github.com/ggml-org/llama.cpp/blob/18e1bd7e513971330432b4d0f5b217cf5237dbc1/tools/gguf-split/gguf-split.cpp#L243-L277), [merge zero marker](https://github.com/ggml-org/llama.cpp/blob/18e1bd7e513971330432b4d0f5b217cf5237dbc1/tools/gguf-split/gguf-split.cpp#L505-L509).

### Test and deploy

`python3 fixtures.py` regenerates deterministic tiny synthetic fixtures. `node test.mjs` runs parser and CLI checks. The fixtures are not model downloads. See `PAGES.md` for the release checklist and planned Pages address.

MIT applies only to this project's original source, synthetic fixtures and accompanying documentation. No upstream code, production assets, pretrained weights, credentials or private material are bundled. This project was built with AI assistance.
