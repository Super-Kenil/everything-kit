const ACTION_VERBS = new Set(
  ("accelerated achieved acquired adapted administered advised analysed analyzed architected arranged assembled assessed " +
    "audited authored automated balanced boosted briefed budgeted built calculated captured chaired championed coached " +
    "coded collaborated collected completed composed conceived conducted configured consolidated constructed consulted " +
    "contributed controlled converted coordinated created cultivated cut debugged decreased defined delivered " +
    "demonstrated deployed designed detected developed devised diagnosed directed discovered documented doubled drafted " +
    "drove earned edited eliminated enabled engineered enhanced established evaluated examined executed expanded " +
    "expedited facilitated finalised finalized fixed forecasted formulated fostered founded generated grew guided " +
    "handled headed hired identified illustrated implemented improved increased influenced initiated innovated installed " +
    "instituted instructed integrated interviewed introduced invented investigated launched led leveraged liaised " +
    "maintained managed mapped marketed maximised maximized measured mediated mentored merged migrated minimised " +
    "minimized modelled modeled modernised modernized monitored motivated negotiated onboarded operated optimised " +
    "optimized orchestrated organised organized originated overhauled oversaw owned partnered performed pioneered " +
    "planned prepared presented prevented processed produced programmed promoted proposed prototyped provided published " +
    "raised ran rebuilt recommended reconciled recruited redesigned reduced refactored refined reorganised reorganized " +
    "replaced reported represented researched resolved restructured revamped reviewed revised saved scaled scheduled " +
    "secured selected served shipped simplified sold solved sourced spearheaded standardised standardized started " +
    "streamlined strengthened structured supervised supplied supported surpassed taught tested tracked trained " +
    "transformed translated trimmed tripled troubleshot unified upgraded validated verified won wrote").split(" "),
);

export function startsWithAction(line: string): boolean {
  const first = line.trim().split(/\s+/)[0]?.toLowerCase().replace(/[^a-z-]/g, "") ?? "";
  return ACTION_VERBS.has(first.replace(/^(co|re)-/, ""));
}
