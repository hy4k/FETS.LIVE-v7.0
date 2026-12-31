export const roles = ["Front office", "Admin", "Lab"];
export const phases = ["Opening", "Check-in", "Exam session", "Closing"];
export const hints = [
  "Work in parallel. Confirm all three areas are ready before the first candidate enters.",
  "Admit one candidate at a time. Follow the exam provider’s check-in rules.",
  "Repeat for the afternoon session. Keep reception and CCTV covered during every handover.",
  "Repeat the checkout steps for every candidate. Finish the reports after the last session.",
];
export type Person = { id: string; name: string; cover?: boolean };
export type Task = {
  id: string;
  phase: number;
  role: number;
  title: string;
  detail: string;
  logs: { time: string; person: string }[];
};
export type Plan = {
  team: string[];
  slots: Slot[];
  tasks: Task[];
  pause: null | { person: string; cover: string; kind: number; at: number };
  taken: string[];
};
export type Snapshot = {
  manager?: boolean;
  archived?: Person[];
  version: number;
  people: Person[];
  plan: Plan | null;
  sessions?: string[];
};
export type Store = {
  read: (centre: string, day: string) => Promise<Snapshot>;
  write: (
    centre: string,
    day: string,
    version: number,
    plan: Plan,
  ) => Promise<Snapshot>;
};
export const breaks = ["Morning", "Lunch", "Afternoon"];
export type Slot = { time: string; minutes: number };
export function defaultSlots(): Slot[] {
  return [
    "10:00",
    "10:15",
    "10:30",
    "12:30",
    "13:00",
    "13:30",
    "15:30",
    "15:45",
    "16:00",
  ].map((time, i) => ({ time, minutes: i >= 3 && i < 6 ? 30 : 15 }));
}
export function nowIST() {
  return new Date(Date.now() + 19800000).toISOString().slice(11, 16);
}
export function prettyTime(s: string) {
  const h = Number(s.slice(0, 2));
  return (h % 12 || 12) + s.slice(2) + (h >= 12 ? " pm" : " am");
}
export function conflict(slots: Slot[]) {
  const sorted = slots
    .map(({ time, minutes }) => ({
      at: Number(time.slice(0, 2)) * 60 + Number(time.slice(3)),
      minutes,
    }))
    .sort((a, b) => a.at - b.at);
  return sorted.some(
    ({ at, minutes }, i) => at + minutes > (sorted[i + 1]?.at ?? 1440),
  );
}
export function start(): Plan {
  const tasks: Task[] = [];
  function add(phase: number, role: number, title: string, detail: string) {
    tasks.push({
      phase,
      role,
      title,
      detail,
      id: "t" + tasks.length,
      logs: [],
    });
  }
  add(
    0,
    0,
    "Unlock the centre",
    "Open the entrance and prepare the front desk.",
  );
  add(
    0,
    0,
    "Turn on lights and AC",
    "Cover the front desk, waiting area, admin office and lab.",
  );
  add(
    0,
    0,
    "Check shared areas",
    "Inspect the washroom, waiting area and entrance for cleanliness.",
  );
  add(
    0,
    1,
    "Start the admin PC and server",
    "Work with Lab to start all computers and confirm the systems are ready.",
  );
  add(
    0,
    1,
    "Open the exam platforms",
    "Open the required exam software, FETS.Live and Gmail on the admin PC with Lab.",
  );
  add(
    0,
    1,
    "Run RMA",
    "Complete the required RMA checks. Report any fault to the lead before using an affected station.",
  );
  add(
    0,
    2,
    "Start every workstation",
    "Help Admin start the computers and check the required platforms.",
  );
  add(
    0,
    2,
    "Check the DVR",
    "Confirm cameras and recording are working. Report any gaps to the lead.",
  );
  add(
    0,
    2,
    "Check desks and chairs",
    "Remove anything left from yesterday. Check chair positions and make sure seat numbers are visible.",
  );
  add(
    0,
    1,
    "Prepare stationery and lists",
    "Count coloured A4 sheets and pencils. Prepare the roster and sign-in sheets.",
  );
  add(
    0,
    2,
    "Check lockers and keys",
    "Check that all lockers are empty and every key is on the board.",
  );
  add(
    1,
    0,
    "Welcome each candidate",
    "Record name, phone number and exam in the visitor database. Keep candidate information out of this board.",
  );
  add(
    1,
    0,
    "Verify the booking and original ID",
    "Match the name exactly against today’s list. Check the original ID is valid. Refer discrepancies to the lead.",
  );
  add(
    1,
    0,
    "Brief and send one at a time",
    "Give the candidate briefing. Wait for a free seat and confirmation from inside.",
  );
  add(
    1,
    2,
    "Screen each candidate",
    "Complete the required body scan following the provider’s procedure, then direct the candidate to the person assigned to check-in.",
  );
  add(
    1,
    1,
    "Complete check-in and assign a seat",
    "Confirm the correct candidate, exam and session. Finish check-in and tell the escort the workstation number.",
  );
  add(
    1,
    2,
    "Escort the candidate",
    "After the seat is confirmed, walk the candidate to the assigned workstation.",
  );
  add(
    2,
    0,
    "Watch for the next arrivals",
    "From around 11 am watch the entrance or monitor. Greet arrivals at reception. Repeat for the afternoon session.",
  );
  add(
    2,
    0,
    "Coordinate admission",
    "Wait for confirmation of a free seat. Repeat the check-in sequence one candidate at a time.",
  );
  add(
    2,
    1,
    "Monitor CCTV continuously",
    "Arrange explicit cover before leaving the monitors. Follow the provider’s logging procedure.",
  );
  add(
    2,
    2,
    "Walk the lab every 10 minutes",
    "Complete and record each round in the existing monitoring log. Hand over the next round before a break.",
  );
  add(
    2,
    1,
    "File reports as required",
    "File CPR and ServiceDirect reports when needed. Flag unresolved issues to the lead.",
  );
  add(
    2,
    0,
    "Update FETS.Live",
    "Update Calendar and Candidate Tracker for each session.",
  );
  add(
    2,
    2,
    "Coordinate extra duties",
    "Agree who handles additional work assigned by Mithun. Keep reception, CCTV and lab walks covered.",
  );
  add(
    3,
    2,
    "Reconcile scratch sheets and pencils",
    "Collect everything from each candidate. Match the returned sheet count to the number issued. Escalate discrepancies.",
  );
  add(
    3,
    0,
    "Collect locker keys",
    "Check the key is back and the candidate has collected all belongings before leaving quietly.",
  );
  add(
    3,
    2,
    "Check workstation shutdown",
    "After the final use of each seat, verify the workstation has been shut down.",
  );
  add(
    3,
    1,
    "Send required reports",
    "Complete any remaining provider reports and hand over unresolved issues.",
  );
  return {
    tasks,
    slots: defaultSlots(),
    team: ["", "", ""],
    pause: null,
    taken: [],
  };
}
