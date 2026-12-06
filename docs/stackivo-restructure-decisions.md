# Stackivo restructure — decision register

## Approved — 6 December 2026

The founder explicitly accepted the six recommendations from the product audit. These establish the direction, not approval to implement every future proposal.

| ID | Approved decision | Implication |
|---|---|---|
| D01 | Initial target: Indian creators, freelancers and small agencies with existing overdue commercial invoices | Start with urgent, validated payment pain; expand segments only with evidence |
| D02 | One ecosystem, one login/workspace; independent products | Don't fork the application or force adoption of the complete OS |
| D03 | Bring your own invoice | Support manual external receivables before pursuing full accounting connectors; preserve native records |
| D04 | Collectant first; bounded Reviewer and Verifier supporting capabilities before independent launch | Ivo is optional orchestration; discover and validate more agents against real pain points |
| D05 | Human-assisted pilot/recovery coordination only with authorisation | Evaluate external providers and operational feasibility before commercial recovery services or promises |
| D06 | Architecture must support modular grants; pricing deferred | Preserve current subscriptions and early-access behavior until outcome and demand evidence exists |

## Planning gates

1. **Problem and agent portfolio:** founder supplies additional pain points; map existing evidence, severity, adoption friction, actual mechanisms, candidate products and measurable outcomes. Distinguish hypotheses from validated problems.
2. **Portfolio decisions:** approve a small set of acquisition jobs, supporting capabilities, and deferred items. Do not approve agents solely because an LLM can perform a task.
3. **Product specifications:** define focused user journeys, independent activation, data dependencies, human involvement and acceptance criteria. Specify Collectant first while maintaining shared architecture for the portfolio.
4. **Technical restructure plan:** audit dependencies, design minimal compatible capability/receivable boundaries, migration and rollback, access and entitlement checks. Approve before coding.
5. **Incremental implementation and validation:** implement bounded vertical slices, test each, preserve existing accounts and data. Continue collection outcome experiments and model evaluation with their existing release gates.
6. **Expansion and commercialisation:** validate independent demand, then decide bundles, pricing, services and distribution. No automatic pricing or access changes during planning.

Each gate has a separate review and approval. No wholesale rewrite, autonomous client communication, model rollout or paid packaging is implied by the approvals above.

## Subsequent planning decisions

On 6 December 2026, the founder approved continuation from the standalone Collectant specification into technical architecture review (three case paths, manual external invoice intake, and Reviewer/Verifier supporting boundaries). See [Collectant product specification](stackivo-collectant-product-spec.md) and [technical architecture proposal](stackivo-collectant-technical-architecture.md). Specific data migrations, code changes, runtime rollout and execution remain pending review. Recommended next bounded engineering decision: M0–M1, native-only source-neutral contract and parity validation, before additive data changes.

The founder subsequently approved continuation into M0–M1. Repository inventory and native-only adapter/identity work are recorded in the [M0–M1 checkpoint](stackivo-collectant-m0-m1.md). No database migrations or new product activation have been performed; live database preflight and M2 review are the next gate.
