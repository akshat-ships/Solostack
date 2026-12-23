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

Product direction confirmed on 8 December 2026. System architecture and workflow proofs precede detailed product specs where they depend on shared records, history or action permissions.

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

## Confirmed product direction, 8 December 2026

| ID | Founder decision | Implication |
|---|---|---|
| D07 | Collectant is the acquisition product for agencies, creators and studios. | Standalone intake on an existing receivable is the first entry. Adoption of the rest of the workspace remains optional. |
| D08 | Agents curate a chain of actions for each client, with human oversight prioritized. | Plans should adapt to payer responses and case events. Approval and execution are distinct, and permissions are scoped to each case and action. |
| D09 | The first user outcome is less effort collecting payments. | Measure hands-on creditor time across comparable cases and track payment outcomes, complaints and operator effort alongside it. |
| D10 | Other Stackivo products drive retention and ecosystem adoption. | Carry forward authorized case context and allow related workflow adoption without re-entry or a forced migration. |
| D11 | Every product must deliver its core job independently and improve when related products are connected. | Require standalone, connected and disconnect continuity checks. Reuse the existing product-specific interfaces and common workspace controls. |
| D12 | Use the two previously identified users for first Collectant validation when the supervised workflow is ready. | Treat them as prospective pilot users. Confirm their cases and consent, then use their experience to inform the first release. |

The proposed launch control is specific approval for outbound steps and material changes, with internal preparation and monitoring handled by the system. The founder confirmed human oversight and client-specific planning. The exact sending model and eligibility for standing authorization remain open. See the [system architecture](stackivo-system-architecture.md) and [pilot specification](stackivo-collectant-gate3-pilot-spec.md).

## D13 · Payment refusal, 17 December 2026

An outright refusal to pay is in scope from first intake through resolution. The inability to eliminate all risk is an internal planning constraint. Never imply guaranteed recovery. The [end-to-end proposal](stackivo-collectant-end-to-end.md) describes how to implement this decision. Operational choices and release gates remain proposals.
