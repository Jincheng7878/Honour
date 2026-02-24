export const scenarios = [
  {
    id: "pm_open",
    title: "Open-Ended Project Decisions",
    description:
      "Write your plan each round. The system evaluates impact on time, cost, quality, risk, and morale.",
    initial: {
      week: 1,
      weeksTotal: 10,
      budget: 120000,
      spent: 0,
      morale: 70,
      quality: 70,
      risk: 35,
      scope: 70
    },
    steps: [
      {
        key: "kickoff",
        title: "Kickoff & Planning",
        prompt:
          "Write what you will do for kickoff planning. Mention approach, tools, and risk handling."
      },
      {
        key: "execution_pressure",
        title: "Execution Under Pressure",
        prompt:
          "You are slipping behind schedule. Write your recovery plan without sacrificing quality."
      },
      {
        key: "change_request",
        title: "Stakeholder Change Request",
        prompt:
          "A stakeholder asks for extra features. Write your response and negotiation plan."
      },
      {
        key: "quality_risk",
        title: "Quality & Risk Review",
        prompt:
          "Defects are increasing. Write actions to improve quality and manage risk."
      }
    ]
  }
];

export function getScenario(id) {
  return scenarios.find((s) => s.id === id) || null;
}
