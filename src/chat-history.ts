export type ChatEntry =
  | { kind: 'date' | 'call'; text: string }
  | { kind: 'message'; author: string; time: string; text: string };

export const chatHistory: readonly ChatEntry[] = [
  { kind: "date", text: "3 Nov 2026" },
  { kind: "message", author: "Diego Ramírez", time: "09:12", text: "Hi Ana Karen! I'm Diego, your personal manager at Plata. I'll help you finish your business account application — write here or call me anytime 9:00–19:00." },
  { kind: "message", author: "Ana Karen Morales", time: "09:40", text: "Hi! I'm stuck on the documents step. What is “Constancia de situación fiscal” and where do I get it?" },
  { kind: "message", author: "Diego Ramírez", time: "09:43", text: "It's your tax status certificate from SAT. Download it at sat.gob.mx with your RFC and e.firma or password. It must be issued within the last 3 months." },
  { kind: "message", author: "Ana Karen Morales", time: "09:51", text: "Ok. And for proof of address — can I upload a CFE bill? It's in my husband's name." },
  { kind: "message", author: "Diego Ramírez", time: "09:55", text: "We need it in your or the company's name: CFE, Telmex or water bill not older than 3 months. If the bill is in another name, a lease agreement for the office works too." },
  { kind: "message", author: "Plata", time: "09:55", text: "• Constancia de situación fiscal: download at sat.gob.mx, issued ≤ 3 months ago\n• Proof of address: CFE / Telmex / water bill ≤ 3 months in your or company's name, or lease agreement\n• Next step: upload both documents in the app" },
  { kind: "call", text: "Outgoing call · 16:20 · No answer" },
  { kind: "message", author: "Diego Ramírez", time: "16:22", text: "I tried to call to check how it's going with the documents. Let me know when it's convenient to talk." },
  { kind: "date", text: "4 Nov 2026" },
  { kind: "call", text: "Incoming call · 10:05 · 8 min" },
  { kind: "message", author: "Plata", time: "09:55", text: "• Documents checked: INE ✓, Constancia de situación fiscal ✓, proof of address ✓\n• Acta constitutiva: page 3 is missing — please re-upload the full PDF\n• Video verification booked: Thu, 6 Nov, 12:00 (30 min). Link below" },
  { kind: "message", author: "Diego Ramírez", time: "10:15", text: "Here is your meeting link: meet.plata.mx/v/7KQ2. Please have your original INE and acta constitutiva at hand." },
  { kind: "message", author: "Ana Karen Morales", time: "10:31", text: "What exactly happens at the meeting? Do I need my accountant there?" },
  { kind: "message", author: "Diego Ramírez", time: "10:34", text: "It's a 15–20 min video call: we confirm your identity and ask about your business activity and expected monthly turnover. No accountant needed — only you as legal representative." },
  { kind: "message", author: "Ana Karen Morales", time: "10:35", text: "Perfect, thanks!" },
  { kind: "date", text: "6 Nov 2026" },
  { kind: "call", text: "Outgoing call · 11:30 · 2 min" },
  { kind: "message", author: "Plata", time: "09:55", text: "• Reminder: video verification today at 12:00\n• Client confirmed attendance" },
  { kind: "call", text: "Outgoing call · 12:00 · 22 min" },
  { kind: "message", author: "Plata", time: "09:55", text: "• Identity and business activity verified ✓\n• Pending: re-upload full acta constitutiva\n• After that the application goes to review — decision within 2 business days" },
  { kind: "message", author: "Ana Karen Morales", time: "13:10", text: "Uploaded the full acta now 🙌" },
  { kind: "message", author: "Diego Ramírez", time: "13:14", text: "Got it, everything is in place! Your application is sent to review — I'll write here as soon as there's a decision." },
];
