# Cametrik development workflow

## Graphify architecture map

Graphify is a local development aid, not a runtime dependency or an authoritative
analysis of correctness. Use it for cross-module changes (finance, pricing, quote
PDF, glass ordering, authentication, storage/sync, and shared UI) before editing:

1. From the current checkout, generate or refresh the graph using the isolated
   pinned environment documented in README.md. Run
   `python scripts/refresh_graphify.py` with that environment's Python. Its
   provenance records the commit and the hash of the current source inputs,
   including eligible new/edited files, so never rely on an old snapshot.
2. Read `graphify-out/GRAPH_REPORT.md`. Query relevant symbols with
   `python -m graphify explain "symbol" --graph graphify-out/graph.json` and use
   `affected`, `callers`, `importers`, or `path` as appropriate. For example,
   examine `studioProfit`, `computeReceivables`, `recordedGlassJobCosts`, and
   `generateQuotePdf` for pricing, finance and output changes.
3. Confirm the graph's proposed connections against the actual source and
   regression tests. Dynamic React behavior, database policies, runtime state
   and external services are not fully modeled by static AST analysis.
4. After modifying code, refresh the graph again and run the relevant tests;
   do not commit the graph output, copied source, API keys or customer data.

The refresh script copies only eligible source and static schema files to an
isolated temporary directory, uses code-only extraction and no AI provider,
and writes output to the ignored `graphify-out/` folder. It does not query or
modify Supabase or the live Cametrik app. Do not upload the generated graph to
public hosting or configure a paid/cloud Graphify service without approval.
If Graphify is unavailable, proceed with source inspection and tests and make
the limitation explicit rather than blocking an urgent fix.
