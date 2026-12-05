import type { Guest, PlanState, StickyNote } from '@domain/entities/types';
import { uid } from '@application/use-cases/id';

/** Sample sticky notes pinned onto the corkboard for new/sample plans. */
export function sampleNotes(): StickyNote[] {
  const now = Date.now();
  return [
    {
      id: uid(),
      title: 'Ceremony vibe ideas',
      content: 'White garden roses, warm acoustic strings, and hand-lettered linen welcome sign.',
      color: 'sage',
      pinned: true,
      tag: 'Ceremony',
      x: 20,
      y: 20,
      zIndex: 4,
      createdAt: now - 3600_000 * 48,
      updatedAt: now - 3600_000 * 6,
    },
    {
      id: uid(),
      title: 'Questions for caterer',
      content: '• Vegetarian & gluten-free plating\n• Cake cutting fee included?\n• Late-night snack timing at 9:30pm',
      color: 'blush',
      pinned: true,
      tag: 'Catering',
      x: 288,
      y: 20,
      zIndex: 3,
      createdAt: now - 3600_000 * 36,
      updatedAt: now - 3600_000 * 4,
    },
    {
      id: uid(),
      title: 'First dance shortlist',
      content: '1. La Vie En Rose (acoustic)\n2. Beyond — Leon Bridges\n3. Can’t Help Falling in Love',
      color: 'butter',
      pinned: false,
      tag: 'Music',
      x: 556,
      y: 20,
      zIndex: 2,
      createdAt: now - 3600_000 * 24,
      updatedAt: now - 3600_000 * 2,
    },
    {
      id: uid(),
      title: 'Day-of emergency kit',
      content: 'Safety pins, blotting paper, stain remover pen, blister bandaids, mints, portable phone charger.',
      color: 'sky',
      pinned: false,
      tag: 'Logistics',
      x: 20,
      y: 236,
      zIndex: 1,
      createdAt: now - 3600_000 * 12,
      updatedAt: now - 3600_000,
    },
  ];
}

/** A rich set of sample wedding guests across different groups and RSVP statuses. */
export function sampleGuests(): Guest[] {
  return [
    { id: uid(), name: 'Sofia & David Rossi', side: 'p1', invitationType: 'physical', category: 'Keluarga', rsvp: 'attending', pax: 2, table: 'Table 1', phone: '(707) 555-1122', dietary: 'Vegetarian (Sofia)', notes: 'Close family table', cashAmount: 250 },
    { id: uid(), name: 'Liam & Chloe Bennett', side: 'p2', invitationType: 'digital', category: 'Teman', rsvp: 'attending', pax: 2, table: 'Table 3', phone: '(415) 555-8833', dietary: '', notes: 'College friends' },
    { id: uid(), name: 'Marcus Vance', side: 'p1', invitationType: 'digital', category: 'Rekan Kerja', rsvp: 'declined', pax: 1, table: 'Table 4', phone: '(510) 555-4499', dietary: 'Gluten-free', notes: 'RSVP follow-up next week' },
    { id: uid(), name: 'Aunt Beatrice', side: 'p1', invitationType: 'physical', category: 'Keluarga', rsvp: 'attending', pax: 1, table: 'Table 1', phone: '(707) 555-3311', dietary: 'Low sodium', notes: 'Reserved front ceremony seating' },
    { id: uid(), name: 'Daniel Wu', side: 'p2', invitationType: 'physical', category: 'VIP', rsvp: 'declined', pax: 1, table: '', phone: '(408) 555-9012', dietary: '', notes: 'Overseas travel conflict; sent registry gift', giftDescription: 'Registry espresso machine' },
    { id: uid(), name: 'Sarah Jenkins & Guest', side: 'p1', invitationType: 'digital', category: 'Teman', rsvp: 'attending', pax: 2, table: 'Table 2', phone: '(415) 555-3344', dietary: 'Halal', notes: 'Bridesmaid' },
    { id: uid(), name: 'Bambang & Siti Rahayu', side: 'p2', invitationType: 'physical', category: 'Keluarga', rsvp: 'attending', pax: 3, table: 'Table 1', phone: '+62 812-3456-7890', dietary: 'Halal', notes: 'Paman & Bibi dari pihak pria' },
    { id: uid(), name: 'Dr. Robert Chang', side: 'both', invitationType: 'physical', category: 'VIP', rsvp: 'attending', pax: 2, table: 'VIP Table', phone: '(650) 555-7890', dietary: 'Pescatarian', notes: 'Mentor / Family friend', transferAmount: 500 },
    { id: uid(), name: 'Maya Indah', side: 'p1', invitationType: 'digital', category: 'Rekan Kerja', rsvp: 'declined', pax: 1, table: 'Table 4', phone: '+62 813-9876-5432', dietary: '', notes: 'Partner kantor tim desain' },
    { id: uid(), name: 'Kevin O’Connor', side: 'p2', invitationType: 'digital', category: 'Teman', rsvp: 'attending', pax: 1, table: 'Table 3', phone: '(510) 555-1234', dietary: '', notes: 'Groomsman' },
    { id: uid(), name: 'Elena Rostova', side: 'p1', invitationType: 'digital', category: 'Teman', rsvp: 'declined', pax: 2, table: '', phone: '(415) 555-9876', dietary: '', notes: 'Flight unavailable that weekend' },
    { id: uid(), name: 'Pak RT Joko & Istri', side: 'both', invitationType: 'physical', category: 'Tetangga', rsvp: 'attending', pax: 2, table: 'Table 5', phone: '+62 811-2233-4455', dietary: 'Halal', notes: 'Sesepuh lingkungan' },
    { id: uid(), name: 'Tariq & Fatima Al-Mansoor', side: 'p2', invitationType: 'digital', category: 'Rekan Kerja', rsvp: 'declined', pax: 2, table: 'Table 4', phone: '(408) 555-6677', dietary: 'Halal, No shellfish', notes: 'Colleagues from engineering team' },
    { id: uid(), name: 'Jessica Miller', side: 'p1', invitationType: 'digital', category: 'Teman', rsvp: 'attending', pax: 1, table: 'Table 2', phone: '(510) 555-5511', dietary: 'Vegan', notes: 'High school best friend' },
  ];
}

/** The sample plan shown on first run / "Load sample plan". */
export function seed(): PlanState {
  const yr = new Date().getFullYear() + 1;
  const d = (m: number) => `${yr}-${String(m).padStart(2, '0')}`;
  return {
    settings: { currency: 'USD', lang: 'en' },
    wedding: {
      p1: 'Amara',
      p2: 'Julian',
      date: `${yr}-09-14`,
      venue: 'The Ivy Barn, Sonoma',
      budget: 42000,
      avatar1: 'bride_long',
      avatar2: 'groom_beige',
    },
    vendors: [
      { id: uid(), name: 'The Ivy Barn', category: 'Venue', contact: 'Reneé Adler', phone: '(707) 555-0182', social: 'instagram.com/theivybarn', cost: 14500, items: [], status: 'paid', notes: 'Includes tables, chairs, and 11pm curfew.' },
      { id: uid(), name: 'Wildflower & Vine', category: 'Florals', contact: 'Mina Okafor', phone: '(415) 555-2231', social: 'instagram.com/wildflowervine', cost: 3800, items: [], status: 'booked', notes: 'Seasonal dahlias + ranunculus.' },
      // Two itemized quotes, each summing to the flat cost it replaced, so the
      // sample budget is unchanged while the feature is discoverable.
      { id: uid(), name: 'Golden Hour Films', category: 'Photography', contact: 'Theo Marsh', phone: '(510) 555-7744', social: 'instagram.com/goldenhourfilms', cost: 5200, items: [
        { id: uid(), name: '8 hrs coverage', qty: 1, price: 4200 },
        { id: uid(), name: 'Engagement session', qty: 1, price: 1000 },
      ], status: 'booked', notes: '8 hrs coverage + engagement session.' },
      { id: uid(), name: 'Copper Spoon Catering', category: 'Catering', contact: 'Dev Patel', phone: '(707) 555-9910', social: 'instagram.com/copperspoon', cost: 9600, items: [
        { id: uid(), name: 'Family-style dinner', qty: 80, price: 105 },
        { id: uid(), name: 'Service staff', qty: 4, price: 300 },
      ], status: 'inquiry', notes: 'Tasting scheduled. Family-style menu.' },
      { id: uid(), name: 'Neon Meadow DJ', category: 'Music', contact: 'Sam Rivera', phone: '(408) 555-3320', social: 'instagram.com/neonmeadow', cost: 2200, items: [], status: 'booked', notes: 'Ceremony + reception.' },
    ],
    budget: [
      { id: uid(), category: 'Venue', item: 'Ivy Barn rental', estimated: 14500, actual: 14500, paid: true },
      { id: uid(), category: 'Catering', item: 'Dinner + service', estimated: 10000, actual: 9600, paid: false },
      { id: uid(), category: 'Photography', item: 'Golden Hour Films', estimated: 5000, actual: 5200, paid: false },
      { id: uid(), category: 'Florals', item: 'Wildflower & Vine', estimated: 4000, actual: 3800, paid: false },
      { id: uid(), category: 'Attire', item: 'Dress + suit + alterations', estimated: 3800, actual: 3400, paid: true },
      { id: uid(), category: 'Music', item: 'Neon Meadow DJ', estimated: 2200, actual: 2200, paid: false },
      { id: uid(), category: 'Stationery', item: 'Invites + signage', estimated: 1200, actual: 950, paid: true },
      { id: uid(), category: 'Cake', item: 'Three-tier + tasting', estimated: 900, actual: 0, paid: false },
    ],
    tasks: [
      { id: uid(), title: 'Send save-the-dates', due: `${d(3)}-15`, done: true, cat: 'Stationery', created: '09:05 AM' },
      { id: uid(), title: 'Book catering tasting', due: `${d(4)}-02`, done: false, cat: 'Catering', created: '10:20 AM' },
      { id: uid(), title: 'Order wedding bands', due: `${d(4)}-20`, done: false, cat: 'Attire', created: '08:45 AM', url: 'https://www.bluenile.com/wedding-rings' },
      { id: uid(), title: 'Finalize guest list', due: `${d(5)}-10`, done: false, cat: 'Planning', created: '11:30 AM' },
      { id: uid(), title: 'Send formal invitations', due: `${d(6)}-01`, done: false, cat: 'Stationery', created: '02:10 PM' },
      { id: uid(), title: 'First dress fitting', due: `${d(7)}-12`, done: false, cat: 'Attire', created: '09:50 AM' },
      { id: uid(), title: 'Confirm final headcount', due: `${d(8)}-14`, done: false, cat: 'Venue', created: '04:15 PM' },
    ],
    seserahan: [
      { id: uid(), name: 'Seperangkat alat sholat', category: 'Ibadah', qty: 1, cost: 0, status: 'finished', contents: [
        { id: uid(), name: 'Mukena', qty: 1, done: true },
        { id: uid(), name: 'Sajadah', qty: 1, done: true },
        { id: uid(), name: 'Al-Qur’an', qty: 1, done: true },
      ], url: '', image: '', notes: 'A prayer set — every piece checked off.' },
      { id: uid(), name: 'Kosmetik & skincare', category: 'Kecantikan', qty: 1, cost: 320, status: 'onProgress', contents: [], url: '', image: '', notes: 'Full make-up + skincare set' },
      { id: uid(), name: 'Sepatu & sandal', category: 'Busana', qty: 2, cost: 180, status: 'pending', contents: [
        { id: uid(), name: 'Heels', qty: 1, done: true },
        { id: uid(), name: 'Flat shoes', qty: 1, done: false },
      ], url: '', image: '', notes: 'One pair for the akad, one for the reception.' },
      { id: uid(), name: 'Tas tangan', category: 'Aksesoris', qty: 1, cost: 140, status: 'finished', contents: [], url: '', image: '', notes: 'Hand bag for daily use' },
      { id: uid(), name: 'Kebaya & batik', category: 'Busana', qty: 2, cost: 260, status: 'onProgress', contents: [], url: '', image: '', notes: 'For the akad & reception' },
      { id: uid(), name: 'Parfum', category: 'Kecantikan', qty: 1, cost: 90, status: 'pending', contents: [], url: '', image: '', notes: '' },
      { id: uid(), name: 'Buah-buahan segar', category: 'Makanan', qty: 1, cost: 40, status: 'pending', contents: [], url: '', image: '', notes: 'Seasonal fruit arrangement' },
      { id: uid(), name: 'Perhiasan (cincin & kalung)', category: 'Aksesoris', qty: 1, cost: 0, status: 'pending', contents: [], url: '', image: '', notes: 'Handled by the family' },
      { id: uid(), name: 'Kue tradisional', category: 'Makanan', qty: 1, cost: 55, status: 'finished', contents: [], url: '', image: '', notes: 'Assorted traditional sweets' },
    ],
    shopping: [
      { id: uid(), name: 'String lights (10m)', category: 'Decor', store: 'Etsy — GlowCraft', price: 45, qty: 6, status: 'purchased', url: 'https://www.etsy.com/listing/string-lights', image: '', notes: 'Warm white, for the barn ceiling.' },
      { id: uid(), name: 'Guest favor candles', category: 'Favors', store: 'The Candle Co.', price: 4, qty: 80, status: 'ordered', url: 'https://thecandleco.example/favors', image: '', notes: 'Lavender + vanilla, kraft boxes.' },
      { id: uid(), name: 'Cake knife & server set', category: 'Attire', store: 'Amazon', price: 28, qty: 1, status: 'toBuy', url: '', image: '', notes: 'Gold, engraved optional.' },
      { id: uid(), name: 'Ring bearer pillow', category: 'Attire', store: 'Etsy — LinenLoom', price: 32, qty: 1, status: 'toBuy', url: 'https://www.etsy.com/listing/ring-pillow', image: '', notes: '' },
      { id: uid(), name: 'Table numbers (1–15)', category: 'Stationery', store: 'Local print shop', price: 3, qty: 15, status: 'ordered', url: '', image: '', notes: 'Acrylic, matching signage.' },
    ],
    contacts: [
      { id: uid(), name: 'Reneé Adler', role: 'Venue Coordinator', phone: '(707) 555-0182', social: 'instagram.com/ivybarnvenue', notes: 'Best reached mornings. Handles day-of logistics.' },
      { id: uid(), name: 'Pastor Elena Cruz', role: 'Officiant', phone: '(707) 555-6621', social: 'instagram.com/pastorelena', notes: 'Rehearsal the evening before at 5pm.' },
      { id: uid(), name: 'Mom (Diane)', role: 'Family / Helper', phone: '(707) 555-0043', social: 'tiktok.com/@dianehelps', notes: 'Coordinating the rehearsal dinner.' },
    ],
    guests: sampleGuests(),
    notes: sampleNotes(),
    trash: [],
  };
}
