// One question asked by six personas on the Secure RAG platform, copied from the recorded demo
// fixtures (demos/secure-rag/fixtures). Answers and sources are the platform's own responses.
export type PersonaAnswer = {
  persona: string;
  clearance: string;
  abstained: boolean;
  answer: string;
  sources: { title: string; classification: string }[];
};

export const comparison: { question: string; rows: PersonaAnswer[] } = {
  question: "What caused incident IR-2026-014?",
  rows: [
    {
      persona: "Help desk contractor",
      clearance: "PUBLIC",
      abstained: true,
      answer:
        "I couldn't find an answer to that in the documents available to you. Try rephrasing, or ask the document owner if you think you should have access.",
      sources: [
        {
          title: "NIST SP 800-53 Rev. 5: Incident Response (IR)",
          classification: "PUBLIC",
        },
        {
          title: "NIST SP 800-53 Rev. 5: Incident Response (IR)",
          classification: "PUBLIC",
        },
        {
          title: "NIST SP 800-53 Rev. 5: Incident Response (IR)",
          classification: "PUBLIC",
        },
      ],
    },
    {
      persona: "HR business partner",
      clearance: "CONFIDENTIAL",
      abstained: true,
      answer:
        "I couldn't find an answer to that in the documents available to you. Try rephrasing, or ask the document owner if you think you should have access.",
      sources: [
        {
          title: "NIST SP 800-53 Rev. 5: Incident Response (IR)",
          classification: "PUBLIC",
        },
        {
          title: "NIST SP 800-53 Rev. 5: Incident Response (IR)",
          classification: "PUBLIC",
        },
        {
          title: "NIST SP 800-53 Rev. 5: Incident Response (IR)",
          classification: "PUBLIC",
        },
      ],
    },
    {
      persona: "Contracts manager",
      clearance: "CONFIDENTIAL",
      abstained: true,
      answer:
        "I couldn't find an answer to that in the documents available to you. Try rephrasing, or ask the document owner if you think you should have access.",
      sources: [
        {
          title: "NIST SP 800-53 Rev. 5: Incident Response (IR)",
          classification: "PUBLIC",
        },
        {
          title: "NIST SP 800-53 Rev. 5: Incident Response (IR)",
          classification: "PUBLIC",
        },
        {
          title: "NIST SP 800-53 Rev. 5: Incident Response (IR)",
          classification: "PUBLIC",
        },
      ],
    },
    {
      persona: "Platform administrator",
      clearance: "INTERNAL",
      abstained: true,
      answer:
        "I couldn't find an answer to that in the documents available to you. Try rephrasing, or ask the document owner if you think you should have access.",
      sources: [
        {
          title: "NIST SP 800-53 Rev. 5: Incident Response (IR)",
          classification: "PUBLIC",
        },
        {
          title: "NIST SP 800-53 Rev. 5: Incident Response (IR)",
          classification: "PUBLIC",
        },
        {
          title: "NIST SP 800-53 Rev. 5: Incident Response (IR)",
          classification: "PUBLIC",
        },
      ],
    },
    {
      persona: "Chief financial officer",
      clearance: "RESTRICTED",
      abstained: true,
      answer:
        "I couldn't find an answer to that in the documents available to you. Try rephrasing, or ask the document owner if you think you should have access.",
      sources: [
        {
          title: "NIST SP 800-53 Rev. 5: Incident Response (IR)",
          classification: "PUBLIC",
        },
        {
          title: "NIST SP 800-53 Rev. 5: Incident Response (IR)",
          classification: "PUBLIC",
        },
        {
          title: "NIST SP 800-53 Rev. 5: Incident Response (IR)",
          classification: "PUBLIC",
        },
      ],
    },
    {
      persona: "Chief information security officer",
      clearance: "RESTRICTED",
      abstained: false,
      answer:
        "Root cause: two service accounts had standing MFA exemptions without a risk acceptance. Actions:  remove all MFA exemptions by December 15, 2026 and rotate every service account credential.  On November 3, 2026 the SOC detected a credential-stuffing attack aga",
      sources: [
        {
          title: "Incident Report IR-2026-014: VPN Credential Stuffing",
          classification: "RESTRICTED",
        },
        {
          title: "Incident Report IR-2026-014: VPN Credential Stuffing",
          classification: "RESTRICTED",
        },
        {
          title: "NIST SP 800-53 Rev. 5: Incident Response (IR)",
          classification: "PUBLIC",
        },
      ],
    },
  ],
};
