// Per-person privacy inside a two-person space. Each person can hide their own budget details;
// the server then sends a redacted copy to the other person and keeps the hidden data on save.
import { EXPENSES, GOALS, newPlan, newState, ownerShareOf } from './finance.js';

export const otherRole = role => role === 'owner' ? 'partner' : 'owner';

export function hiddenFrom(state, viewer) {
  return state.members[otherRole(viewer)].private === true;
}

export function redactFor(state, viewer) {
  if (!hiddenFrom(state, viewer)) return state;
  const other = otherRole(viewer);
  const next = structuredClone(state);
  const member = next.members[other];
  const share = ownerShareOf(state);
  next.members[other] = {
    name: member.name, income: null, siblingRate: 0, supportName: '', essential: null, noExpenses: true,
    budget: Object.fromEntries(EXPENSES.map(([key]) => [key, 0])), expenseNames: {}, extraExpenses: [],
    opening: Object.fromEntries(GOALS.map(key => [key, null])), private: true, hidden: true,
  };
  next.plans[other] = newPlan();
  next.actual[other] = {};
  next.positions[other] = {};
  // The split still needs the ratio; a ratio is the only thing an income-based split can reveal.
  next.joint.lockedShare = share;
  return next;
}

export class PrivacyError extends Error {}

export function personalPlanView(state,role) {
  const {joint}=newState();
  const other=otherRole(role);
  const scoped=redactFor({...state,joint,members:{...state.members,[other]:{...state.members[other],private:true}}},role);
  scoped.members[other].name='Anggota';
  scoped.plans.joint=newPlan();
  delete scoped.joint.lockedShare;
  return scoped;
}

export function mergePersonalPlan(stored,incoming,role) {
  return {...stored,onboarded:stored.onboarded||incoming.onboarded,
    members:{...stored.members,[role]:{...incoming.members[role],hidden:false,private:stored.members[role].private}},
    plans:{...stored.plans,[role]:incoming.plans[role]},
    actual:{...stored.actual,[role]:incoming.actual[role]},
    positions:{...stored.positions,[role]:incoming.positions[role]}};
}

// Combines a save from `viewer` with the stored plan so the other person's private data and choices stay theirs.
export function mergeFromViewer(stored, incoming, viewer) {
  const other = otherRole(viewer);
  const next = structuredClone(incoming);
  if (stored.members[other].private || incoming.members[other].hidden) {
    next.members[other] = structuredClone(stored.members[other]);
    next.plans[other] = structuredClone(stored.plans[other]);
    next.actual[other] = structuredClone(stored.actual[other]);
    next.positions[other] = structuredClone(stored.positions[other]);
  }
  next.members[other].private = stored.members[other].private === true;
  for (const role of ['owner', 'partner']) next.members[role].hidden = false;
  delete next.joint.lockedShare;
  if (next.joint.mode === 'combined' && (next.members.owner.private || next.members.partner.private)) {
    throw new PrivacyError('Anggaran Gabungan perlu detail kedua orang terbuka. Matikan opsi rahasiakan detail dulu.');
  }
  return next;
}
