// Sample (fictional) demo data. Built by actually running the billing engine for Oct and Nov 2026,
// so every seeded invoice, period reference and next-billing date is consistent with the engine.
import { TODAY, addDays, addMonths, rng, round2, sum } from '@/lib/domain/util';
import { invBalance, find, recordPayment, newJob, payUnallocated } from '@/lib/domain/engine';
import { ensureRenewalJobs, completeVisit } from '@/lib/domain/renewals';

const R = rng(20261207);
const pick = (a) => a[Math.floor(R() * a.length)];

const employees = [
  ['E001', 'Rajesh Menon', 'Owner / Super Admin', 'All Kerala', '2021-04-01', 0],
  ['E002', 'Anitha Nair', 'Manager', 'Kochi HQ', '2021-06-15', 38000],
  ['E003', 'Deepa Pillai', 'Accountant', 'Kochi HQ', '2022-01-10', 24000],
  ['E004', 'Arjun Krishnan', 'Sales Employee', 'Kochi & Thrissur', '2022-07-01', 18000],
  ['E005', 'Neha Thomas', 'Sales Employee', 'Trivandrum & Kollam', '2023-03-20', 17000],
  ['E006', 'Vishnu Prasad', 'Field Technician', 'Kochi Central', '2022-02-14', 17000],
  ['E007', 'Akhil Mohan', 'Field Technician', 'Kakkanad & Aluva', '2022-09-05', 16000],
  ['E008', 'Sreejith K', 'Field Technician', 'Trivandrum', '2023-01-09', 16000],
  ['E009', 'Jithin Joseph', 'Field Technician', 'Thrissur & Kottayam', '2023-08-21', 15000],
  ['E010', 'Rahul Das', 'Field Technician', 'Kozhikode & Malabar', '2024-02-01', 15000],
].map(([id, name, role, area, joined, salary], i) => ({
  id, name, role, area, joined, salary, status: 'Active', phone: `+91 98470 ${String(21140 + i * 137).padStart(5, '0')}`,
  email: name.toLowerCase().split(' ')[0] + '@aerabengaluru-demo.in',
}));

const products = [
  ['FR001', 'Ocean Breeze', 'Fresh', '500 ml', 'SUP01', 260, 520, 64, 25],
  ['FR002', 'Lavender Calm', 'Floral', '500 ml', 'SUP01', 280, 560, 41, 25],
  ['FR003', 'Sandalwood Royale', 'Woody', '500 ml', 'SUP02', 390, 780, 22, 20],
  ['FR004', 'Mullappoo Jasmine', 'Floral', '500 ml', 'SUP02', 310, 620, 38, 20],
  ['FR005', 'Lemongrass Fresh', 'Herbal', '500 ml', 'SUP02', 220, 450, 55, 20],
  ['FR006', 'Oud Noir', 'Oriental', '300 ml', 'SUP05', 420, 850, 9, 10],
  ['FR007', 'White Tea', 'Fresh', '500 ml', 'SUP01', 300, 600, 47, 20],
  ['FR008', 'Vanilla Musk', 'Gourmand', '500 ml', 'SUP05', 290, 580, 30, 15],
  ['FR009', 'Green Apple', 'Fruity', '500 ml', 'SUP05', 210, 420, 26, 15],
  ['FR010', 'Clinical Cool Mint', 'Neutral', '500 ml', 'SUP01', 240, 480, 18, 25],
  ['FR011', 'Rose Garden', 'Floral', '300 ml', 'SUP05', 270, 540, 33, 15],
  ['FR012', 'Citrus Zest', 'Citrus', '500 ml', 'SUP02', 230, 460, 44, 20],
  ['FR013', 'Cardamom Spice', 'Spice', '300 ml', 'SUP02', 350, 700, 12, 10],
  ['FR014', 'Coconut Breeze', 'Tropical', '500 ml', 'SUP02', 250, 500, 36, 15],
  ['FR015', 'Fresh Linen', 'Fresh', '500 ml', 'SUP01', 260, 520, 7, 15],
].map(([id, name, category, size, supplierId, cost, price, stock, min]) => ({ type: 'Refill', id, name, sku: 'SKU-' + name.replace(/[^A-Z]/g, '').padEnd(3, 'X') + '-' + size.replace(/\D/g, ''), category, size, supplierId, cost, price, stock, min, status: 'Active' }));

products.push({ type: 'Machine', id: 'MAC01', name: 'Diffuser machine (standard)', sku: 'SKU-MAC-STD', category: 'Machine', size: 'Wall / table', supplierId: 'SUP03', cost: 4200, price: 3500, stock: 8, min: 3, status: 'Active' }, { type: 'Machine', id: 'MAC02', name: 'HVAC diffuser (large area)', sku: 'SKU-MAC-HVAC', category: 'Machine', size: 'HVAC', supplierId: 'SUP03', cost: 18500, price: 22000, stock: 2, min: 1, status: 'Active' }, { type: 'Battery', id: 'BAT01', name: 'Diffuser battery (AA pair)', sku: 'SKU-BAT-AA', category: 'Battery', size: 'AA × 2', supplierId: 'SUP04', cost: 40, price: 0, stock: 180, min: 60, status: 'Active' }, { type: 'Battery', id: 'BAT02', name: 'Li-ion pack (HVAC units)', sku: 'SKU-BAT-LI', category: 'Battery', size: '3.7 V', supplierId: 'SUP03', cost: 180, price: 0, stock: 24, min: 10, status: 'Active' });

const suppliers = [
  { id: 'SUP01', name: 'Aroma Essentials India', contact: 'Kiran Shah', phone: '+91 98200 41120', email: 'orders@aromaessentials-demo.in', city: 'Mumbai', gstin: '27AAKCA5521K1Z2', terms: 'Net 30', category: 'Fragrance oils' },
  { id: 'SUP02', name: 'Kerala Essential Oils Co.', contact: 'Thomas Kurian', phone: '+91 94470 33218', email: 'sales@keoc-demo.in', city: 'Kochi', gstin: '32AAFCK7710M1Z9', terms: 'Net 15', category: 'Fragrance oils' },
  { id: 'SUP03', name: 'Scentech Devices', contact: 'Prakash Rao', phone: '+91 98450 77102', email: 'b2b@scentech-demo.in', city: 'Bengaluru', gstin: '29AAJCS9012P1Z4', terms: 'Advance', category: 'Diffuser devices' },
  { id: 'SUP04', name: 'Southern Packaging Supplies', contact: 'Meena R', phone: '+91 94430 11876', email: 'meena@sps-demo.in', city: 'Coimbatore', gstin: '33AAQFS3321H1Z1', terms: 'Net 30', category: 'Bottles & packaging' },
  { id: 'SUP05', name: 'Fragrance World Traders', contact: 'Imran Basha', phone: '+91 98410 66290', email: 'imran@fwt-demo.in', city: 'Chennai', gstin: '33AABFF4410C1Z7', terms: 'Net 30', category: 'Fragrance oils' },
];

const plans = [
  { id: 'PL01', name: 'Home Fresh', segment: 'Residential', billFreq: 'Monthly', price: 1499, bottles: 2, devices: 1, replaceEvery: { n: 1, unit: 'months' }, setupFee: 999, desc: 'One diffuser, two bottles a month for flats and villas.' },
  { id: 'PL02', name: 'Office Standard', segment: 'Business', billFreq: 'Monthly', price: 4999, bottles: 6, devices: 3, replaceEvery: { n: 1, unit: 'months' }, setupFee: 2500, desc: 'Up to 3 zones: reception, cabins, washrooms.' },
  { id: 'PL03', name: 'Office Premium', segment: 'Corporate', billFreq: 'Monthly', price: 9999, bottles: 10, devices: 5, replaceEvery: { n: 1, unit: 'months' }, setupFee: 5000, desc: 'Large floors with HVAC-linked diffusers.' },
  { id: 'PL04', name: 'Hospitality Suite', segment: 'Hotel', billFreq: 'Monthly', price: 12000, bottles: 8, devices: 4, replaceEvery: { n: 30, unit: 'days' }, setupFee: 6000, desc: 'Lobby signature scent plus corridors.' },
  { id: 'PL05', name: 'Clinical Care', segment: 'Hospital / Clinic', billFreq: 'Monthly', price: 7500, bottles: 6, devices: 4, replaceEvery: { n: 30, unit: 'days' }, setupFee: 3000, desc: 'Neutral, hypoallergenic fragrances for clinical spaces.' },
  { id: 'PL06', name: 'Retail Plus', segment: 'Retail', billFreq: 'Monthly', price: 2999, bottles: 4, devices: 2, replaceEvery: { n: 45, unit: 'days' }, setupFee: 1500, desc: 'Shops and boutiques; slower consumption cycle.' },
  { id: 'PL07', name: 'Custom Contract', segment: 'Any', billFreq: 'Custom', price: 0, bottles: 0, devices: 0, replaceEvery: { n: 1, unit: 'months' }, setupFee: 0, desc: 'Negotiated pricing, quantities and schedules.' },
];

const B = (o = {}) => ({ mode: 'Separate', frequency: 'Monthly', billingDay: 1, terms: 15, autoInvoice: true, manualApproval: false, tax: 'GST 18%', delivery: 'WhatsApp', contactName: '', contactEmail: '', group: '', period: 'Calendar month', currency: 'INR', ...o });
const L = (id, name, address, contact, phone, technician, instructions = '') => ({ id, name, address, contact, phone, technician, instructions });

const customers = [
  { id: 'C001', name: 'ABC Technologies', business: 'ABC Technologies Pvt Ltd', type: 'Corporate', contact: 'Ramesh Iyer', email: 'admin@abctechnologies.in', address: 'Infopark Phase 1, Kakkanad, Kochi 682042', gstin: '32AABCA1234F1Z5', pan: 'AABCA1234F', source: 'Referral', salesRep: 'E004', created: '2025-08-12', billing: B({ terms: 45, delivery: 'Email', contactName: 'Accounts Payable', contactEmail: 'ap@abctechnologies.in' }),
    locations: [L('L001', 'Kochi Office', 'Infopark Phase 1, Kakkanad, Kochi', 'Ramesh Iyer', '+91 98950 11223', 'E007', 'Report to security desk; access card issued at gate 2.'), L('L002', 'Trivandrum Office', 'Technopark Phase 3, Kazhakkoottam, Thiruvananthapuram', 'Sneha Pillai', '+91 98950 44112', 'E008', 'Visits only between 10am and 4pm.'), L('L003', 'Warehouse', 'KINFRA Park, Kalamassery, Kochi', 'Biju Varghese', '+91 98950 77321', 'E007', 'Diffusers near loading bay and office cabin.')] },
  { id: 'C002', name: 'Malabar Grand Hotels', business: 'Malabar Grand Hotels Pvt Ltd', type: 'Hotel', contact: 'Fazal Rahman', email: 'gm@malabargrand.in', address: 'Beach Road, Kozhikode 673032', gstin: '32AAHCM8812L1Z3', pan: 'AAHCM8812L', source: 'Direct sales', salesRep: 'E004', created: '2025-05-02', billing: B({ mode: 'Consolidated', terms: 30, delivery: 'WhatsApp + Email', contactName: 'Finance Desk', contactEmail: 'finance@malabargrand.in', group: 'Group billing' }),
    locations: [L('L004', 'Kozhikode Beach Road', 'Beach Road, Kozhikode', 'Fazal Rahman', '+91 94460 22110', 'E010', 'Lobby, banquet hall, 3 floors of corridors. Use service lift.'), L('L005', 'Kochi Marine Drive', 'Marine Drive, Ernakulam', 'Anju Joseph', '+91 94460 55234', 'E006', 'Avoid lobby refills during check-in rush (12–2pm).')] },
  { id: 'C003', name: 'Sunrise Multispeciality Hospital', business: 'Sunrise Healthcare LLP', type: 'Hospital / Clinic', contact: 'Dr. Mathew Jacob', email: 'admin@sunrisehospital.in', address: 'MC Road, Kottayam 686001', gstin: '32AAKFS4410G1Z8', pan: 'AAKFS4410G', source: 'Tender', salesRep: 'E004', created: '2025-03-18', billing: B({ mode: 'Consolidated', terms: 45, delivery: 'Email', contactName: 'Purchase Dept', contactEmail: 'purchase@sunrisehospital.in', tax: 'GST 18%' }),
    locations: [L('L006', 'Main Block', 'MC Road, Kottayam', 'Sr. Lissy', '+91 94470 99120', 'E009', 'Neutral fragrances only. No refills inside ICU/OT. Sign infection-control register.'), L('L007', 'OPD Annex', 'Near KSRTC stand, Kottayam', 'Ajay Kumar', '+91 94470 99121', 'E009', 'Waiting areas and pharmacy.')] },
  { id: 'C004', name: 'Coastal Mall', business: 'Coastal Retail Ventures Pvt Ltd', type: 'Retail', contact: 'Sanjay Warrier', email: 'facilities@coastalmall.in', address: 'Round North, Thrissur 680001', gstin: '32AAECC5521D1Z6', pan: 'AAECC5521D', source: 'Website', salesRep: 'E004', created: '2025-10-05', billing: B({ terms: 30, delivery: 'Email', contactEmail: 'accounts@coastalmall.in' }),
    locations: [L('L008', 'Main Atrium', 'Round North, Thrissur', 'Sanjay Warrier', '+91 98460 33221', 'E009', 'HVAC-linked units on each floor. Refill before 10am mall opening.'), L('L009', 'Food Court', 'Level 3, Round North, Thrissur', 'Divya S', '+91 98460 33229', 'E009', 'Citrus/fresh scents only near food stalls.')] },
  { id: 'C005', name: 'Westbay Software Solutions', business: 'Westbay Software Solutions Pvt Ltd', type: 'Corporate', contact: 'Arun Nambiar', email: 'office@westbaysoft.in', address: 'Tidel Park, Taramani, Chennai 600113', stateCode: '33', gstin: '33AACCW9910E1Z2', pan: 'AACCW9910E', source: 'LinkedIn', salesRep: 'E005', created: '2025-09-14', billing: B({ frequency: 'Quarterly', terms: 30, delivery: 'Email', contactEmail: 'finance@westbaysoft.in' }),
    locations: [L('L010', 'Chennai Office', 'Tidel Park, Taramani, Chennai', 'Arun Nambiar', '+91 98471 88213', 'E008', '')] },
  { id: 'C006', name: 'Spice Route Restaurants', business: 'Spice Route Hospitality LLP', type: 'Restaurant', contact: 'Shaji Thomas', email: 'ops@spiceroute.in', address: 'MG Road, Kochi', gstin: '32AAPFS2210K1Z5', pan: 'AAPFS2210K', source: 'Referral', salesRep: 'E004', created: '2025-06-22', billing: B({ mode: 'Consolidated', terms: 15, delivery: 'WhatsApp + Email', contactEmail: 'accounts@spiceroute.in' }),
    locations: [L('L011', 'MG Road', 'MG Road, Ernakulam', 'Shaji Thomas', '+91 99610 22114', 'E006', 'Washrooms and entrance only.'), L('L012', 'Fort Kochi', 'Princess Street, Fort Kochi', 'Mini Jose', '+91 99610 22115', 'E006', ''), L('L013', 'Kakkanad', 'Seaport-Airport Road, Kakkanad', 'Ravi P', '+91 99610 22116', 'E007', 'Outlet under renovation until January.')] },
  { id: 'C007', name: 'Green Valley Resorts', business: 'Green Valley Resorts & Spa', type: 'Hotel', contact: 'Jose Paul', email: 'manager@greenvalleymunnar.in', address: 'Chithirapuram, Munnar, Idukki', gstin: '32AAGFG3381B1Z4', pan: 'AAGFG3381B', source: 'Trade show', salesRep: 'E004', created: '2025-11-30', billing: B({ terms: 15, delivery: 'WhatsApp' }),
    locations: [L('L014', 'Main Resort', 'Chithirapuram, Munnar', 'Jose Paul', '+91 94953 11220', 'E009', 'Trip planned with Kottayam route. Carry spare bottles.'), L('L015', 'Villa Block', 'Pallivasal, Munnar', 'Jose Paul', '+91 94953 11220', 'E009', 'Seasonal; closed off-season.')] },
  { id: 'C008', name: "St. Mary's Public School", business: "St. Mary's Educational Trust", type: 'Other', contact: 'Fr. George Kallarackal', email: 'office@stmarysschool.in', address: 'Pala, Kottayam', gstin: '', pan: 'AAATS1120Q', source: 'Referral', salesRep: 'E005', created: '2025-07-01', billing: B({ terms: 30, tax: 'Exempt', delivery: 'Email' }),
    locations: [L('L016', 'Main Campus', 'Pala, Kottayam', 'Office Superintendent', '+91 94471 66200', 'E009', 'Paused during school vacation.')] },
  { id: 'C009', name: 'Kerala Fintech Hub', business: 'KFH Coworking Pvt Ltd', type: 'Corporate', contact: 'Lakshmi Menon', email: 'hello@keralafintechhub.in', address: 'Smart City, Kakkanad, Kochi', gstin: '32AAICK7712R1Z1', pan: 'AAICK7712R', source: 'Website', salesRep: 'E004', created: '2025-04-01', billing: B({ frequency: 'Annual', terms: 30, delivery: 'Email' }),
    locations: [L('L017', 'Smart City Campus', 'SmartCity Kochi, Kakkanad', 'Lakshmi Menon', '+91 98952 41100', 'E007', '')] },
  { id: 'C010', name: 'MedCare Diagnostics', business: 'MedCare Diagnostics Pvt Ltd', type: 'Hospital / Clinic', contact: 'Dr. Reena Paul', email: 'admin@medcarediag.in', address: 'Ernakulam North, Kochi', gstin: '32AAFCM6620N1Z7', pan: 'AAFCM6620N', source: 'Direct sales', salesRep: 'E004', created: '2025-09-01', billing: B({ terms: 30, delivery: 'WhatsApp + Email' }),
    locations: [L('L018', 'Ernakulam North', 'Kaloor Road, Ernakulam North', 'Dr. Reena Paul', '+91 98473 21009', 'E006', ''), L('L019', 'Aluva Centre', 'Bank Junction, Aluva', 'Sunil M', '+91 98473 21010', 'E007', '')] },
  ...[
    ['C011', 'Anil Kumar', '', 'Individual', 'Kowdiar, Thiruvananthapuram', 'E008', 'Website', 'E005', '2026-09-28', { terms: 7 }],
    ['C012', 'Priya Varghese', '', 'Residential', 'Panampilly Nagar, Kochi', 'E006', 'Instagram', 'E004', '2025-12-10', { terms: 7 }],
    ['C013', 'Cafe Mocha Bay', 'Mocha Bay Foods', 'Restaurant', 'Beach Road, Kozhikode', 'E010', 'Walk-in', 'E004', '2026-02-11', { terms: 10 }],
    ['C014', 'Trendz Boutique', 'Trendz Fashions', 'Retail', 'Round South, Thrissur', 'E009', 'Referral', 'E004', '2026-01-19', { terms: 10 }],
    ['C015', "Dr. Suresh's Dental Clinic", 'Smile Dental Care', 'Hospital / Clinic', 'Pattom, Thiruvananthapuram', 'E008', 'Google search', 'E005', '2025-11-02', { terms: 15 }],
    ['C016', 'Rhea Mathew', '', 'Residential', 'Kakkanad, Kochi', 'E007', 'Instagram', 'E004', '2026-03-03', { terms: 7 }],
    ['C017', 'Bean & Brew Cafe', 'Bean & Brew', 'Restaurant', 'Vyttila, Kochi', 'E006', 'Walk-in', 'E004', '2025-08-08', { terms: 10 }],
    ['C018', 'Nair & Associates', 'Nair & Associates, Advocates', 'Business', 'MG Road, Kochi', 'E006', 'Referral', 'E004', '2025-10-15', { terms: 15, delivery: 'Email' }],
    ['C019', 'Fitzone Gym', 'Fitzone Fitness Pvt Ltd', 'Business', 'Edappally, Kochi', 'E007', 'Instagram', 'E004', '2026-04-07', { terms: 10 }],
    ['C020', 'Joseph Thomas', '', 'Individual', 'Nagampadam, Kottayam', 'E009', 'Referral', 'E005', '2026-01-25', { terms: 7 }],
    ['C021', 'Lakeside Homestay', 'Lakeside Homestay', 'Hotel', 'Punnamada, Alappuzha', 'E009', 'Google search', 'E005', '2026-05-12', { terms: 10 }],
    ['C022', 'Glow Salon & Spa', 'Glow Beauty Studio', 'Retail', 'Palarivattom, Kochi', 'E006', 'Walk-in', 'E004', '2026-06-01', { terms: 10 }],
    ['C023', 'Hari Shankar', '', 'Residential', 'Poonkunnam, Thrissur', 'E009', 'Website', 'E004', '2025-11-01', { terms: 7 }],
    ['C024', 'Pearl Optical', 'Pearl Opticians', 'Retail', 'Chinnakada, Kollam', 'E008', 'Direct sales', 'E005', '2026-11-18', { terms: 10 }],
    ['C025', 'Meera Krishnan', '', 'Individual', 'Vazhuthacaud, Thiruvananthapuram', 'E008', 'Website', 'E005', '2025-10-20', { terms: 7 }],
  ].map(([id, name, business, type, area, tech, source, rep, created, bo]) => ({
    id, name, business, type, contact: name.replace(/ (Cafe|Boutique|Gym|Salon.*|Homestay|Optical|& Associates)$/, ''), email: name.toLowerCase().replace(/[^a-z]+/g, '.').replace(/^\.|\.$/g, '') + '@gmail.com', address: area, gstin: type === 'Individual' || type === 'Residential' ? '' : '', pan: '', source, salesRep: rep, created,
    billing: B(bo), locations: [L('L' + String(20 + +id.slice(1)).padStart(3, '0'), type === 'Individual' || type === 'Residential' ? 'Home' : 'Main outlet', area, name, '', tech, '')],
  })),
];
customers.forEach((c, i) => {
  c.phone = `+91 9${(846000000 + i * 104729).toString().slice(0, 4)} ${(10000 + i * 7919) % 90000 + 10000}`;
  c.whatsapp = c.phone;
  c.status = 'Active'; c.notes = ''; c.activities = [];
  c.locations.forEach((l) => { if (!l.phone) l.phone = c.phone; });
});
// extra location for small multi-site customers
find(customers, 'C013').locations.push(L('L060', 'Beach Kiosk', 'South Beach, Kozhikode', 'Faisal', '+91 99460 12001', 'E010', 'Seasonal kiosk.'));
find(customers, 'C015').locations.push(L('L061', 'Kowdiar Branch', 'Kowdiar, Thiruvananthapuram', 'Reception', '+91 99460 12002', 'E008', ''));
find(customers, 'C011').notes = 'Paid advance for 3 months. Prefers Sunday visits.';
find(customers, 'C013').notes = 'Owner travels often; call before visit.';
find(customers, 'C003').notes = 'Hospital requires neutral fragrances; infection-control compliance documents on file.';

// ---- Subscriptions ----
// [id, cust, loc, plan, start, end, freq, amount, bottles, devices, fr, replace, nextBill(first seeded billing), nextReplace(Dec), opts]
const S = (id, customerId, locationId, planId, start, end, billFreq, amount, bottles, devices, fragranceId, replaceEvery, nextBill, nextReplace, o = {}) => ({
  id, customerId, locationId, planId, start, end, billFreq, amount, bottles, devices, fragranceId, replaceEvery, nextBill, nextReplace,
  rental: 0, maintenance: 0, extraBottles: 0, extraBottleRate: 450, discount: 0, oneTime: [],
  setup: { original: 0, discount: 0, final: 0, billed: true }, install: { original: 0, final: 0, billed: true },
  billingDay: +nextBill?.slice(8, 10) || 1, status: 'Active', employeeId: null, instructions: '', billingGroup: '', lastReplace: null, history: [], ...o,
});
const M = (n) => ({ n, unit: 'months' }); const D = (n) => ({ n, unit: 'days' });
const subscriptions = [
  S('SUB-001', 'C001', 'L001', 'PL02', '2025-09-01', '2027-06-30', 'Monthly', 5000, 6, 3, 'FR007', M(1), '2026-10-01', '2026-12-04'),
  S('SUB-002', 'C001', 'L002', 'PL02', '2025-09-01', '2027-06-30', 'Monthly', 3000, 4, 2, 'FR007', M(1), '2026-10-01', '2026-12-09'),
  S('SUB-003', 'C001', 'L003', 'PL07', '2026-01-01', '2027-06-30', 'Monthly', 2000, 2, 1, 'FR005', M(1), '2026-10-01', '2026-12-15'),
  S('SUB-004', 'C002', 'L004', 'PL04', '2025-05-15', '2027-05-14', 'Monthly', 12000, 8, 4, 'FR003', D(30), '2026-10-01', '2026-12-03', { rental: 1600 }),
  S('SUB-005', 'C002', 'L005', 'PL04', '2025-07-01', '2027-06-30', 'Monthly', 9500, 6, 3, 'FR003', D(45), '2026-10-01', '2026-12-11', { rental: 1200 }),
  S('SUB-006', 'C003', 'L006', 'PL05', '2025-04-01', '2027-03-31', 'Monthly', 15000, 10, 6, 'FR010', D(30), '2026-10-01', '2026-12-05', { maintenance: 500 }),
  S('SUB-007', 'C003', 'L007', 'PL05', '2025-04-01', '2027-03-31', 'Monthly', 4500, 3, 2, 'FR010', D(30), '2026-10-01', '2026-12-05'),
  S('SUB-008', 'C004', 'L008', 'PL07', '2025-10-10', '2026-12-14', 'Monthly', 18000, 12, 6, 'FR001', D(21), '2026-10-10', '2026-12-08', { extraBottles: 2, extraBottleRate: 520 }),
  S('SUB-009', 'C004', 'L009', 'PL06', '2026-06-10', '2027-06-09', 'Monthly', 6500, 4, 2, 'FR012', D(45), '2026-10-10', '2026-12-18'),
  S('SUB-010', 'C005', 'L010', 'PL07', '2025-10-01', '2027-09-30', 'Quarterly', 21000, 4, 3, 'FR002', M(2), '2026-10-01', '2026-12-12'),
  S('SUB-011', 'C006', 'L011', 'PL02', '2025-07-01', '2027-06-30', 'Monthly', 4500, 4, 2, 'FR013', M(1), '2026-10-01', '2026-12-06'),
  S('SUB-012', 'C006', 'L012', 'PL02', '2025-07-01', '2027-06-30', 'Monthly', 4000, 4, 2, 'FR013', M(1), '2026-10-01', '2026-12-06'),
  S('SUB-013', 'C006', 'L013', 'PL02', '2025-09-01', '2027-08-31', 'Monthly', 3500, 3, 2, 'FR012', M(1), '2026-10-01', '2026-12-06', { _pauseAfterOct: true }),
  S('SUB-014', 'C007', 'L014', 'PL04', '2025-12-01', '2026-12-31', 'Monthly', 8500, 6, 3, 'FR014', D(30), '2026-10-01', '2026-12-10', { rental: 900 }),
  S('SUB-015', 'C007', 'L015', 'PL06', '2025-12-01', '2026-12-31', 'Monthly', 3000, 4, 2, 'FR014', D(45), '2026-10-01', '2026-12-10', { _pauseAfterOct: true }),
  S('SUB-016', 'C008', 'L016', 'PL02', '2025-07-01', '2027-03-31', 'Monthly', 6000, 6, 4, 'FR005', M(1), '2026-10-01', '2026-12-02', { _pauseAfterOct: true }),
  S('SUB-017', 'C009', 'L017', 'PL07', '2026-04-01', '2027-03-31', 'Annual', 96000, 8, 4, 'FR007', M(1), '2027-04-01', '2026-12-14'),
  S('SUB-018', 'C010', 'L018', 'PL05', '2025-09-01', '2027-08-31', 'Monthly', 4200, 3, 2, 'FR010', D(30), '2026-10-01', '2026-12-07'),
  S('SUB-019', 'C010', 'L019', 'PL05', '2026-02-01', '2027-01-31', 'Monthly', 3800, 3, 2, 'FR010', D(30), '2026-10-01', '2026-12-07'),
  S('SUB-020', 'C011', 'L031', 'PL01', '2026-10-01', '2027-09-30', 'Monthly', 1499, 2, 1, 'FR004', M(1), '2026-10-01', '2026-12-05', { setup: { original: 999, discount: 999, final: 0, billed: false } }),
  S('SUB-021', 'C012', 'L032', 'PL01', '2025-12-10', '2026-12-09', 'Monthly', 1299, 2, 1, 'FR002', M(1), '2026-10-10', '2026-12-10'),
  S('SUB-022', 'C013', 'L033', 'PL06', '2026-02-11', '2027-02-10', 'Monthly', 2499, 3, 2, 'FR008', M(1), '2026-10-11', '2026-12-03'),
  S('SUB-023', 'C014', 'L034', 'PL06', '2026-01-19', '2027-01-18', 'Monthly', 2999, 4, 2, 'FR011', D(45), '2026-10-19', '2026-12-16'),
  S('SUB-024', 'C015', 'L035', 'PL05', '2025-11-02', '2026-12-18', 'Monthly', 1999, 2, 1, 'FR010', M(1), '2026-10-02', '2026-12-02'),
  S('SUB-025', 'C016', 'L036', 'PL01', '2026-03-03', '2027-03-02', 'Monthly', 1799, 2, 1, 'FR001', M(1), '2026-10-03', '2026-12-19'),
  S('SUB-026', 'C018', 'L038', 'PL02', '2025-10-15', '2026-12-12', 'Monthly', 3499, 4, 2, 'FR003', M(1), '2026-10-15', '2026-12-15'),
  S('SUB-027', 'C019', 'L039', 'PL07', '2026-04-07', '2027-04-06', 'Monthly', 3999, 8, 4, 'FR009', M(1), '2026-10-07', '2026-12-07'),
  S('SUB-028', 'C021', 'L041', 'PL06', '2026-05-12', '2027-05-11', 'Monthly', 2299, 3, 2, 'FR014', M(2), '2026-10-12', '2026-12-09'),
  S('SUB-029', 'C022', 'L042', 'PL06', '2026-10-01', '2027-09-30', 'Monthly', 2599, 3, 2, 'FR011', M(1), '2026-10-01', '2026-12-17', { setup: { original: 1500, discount: 500, final: 1000, billed: false } }),
  S('SUB-030', 'C024', 'L044', 'PL07', '2026-11-20', '2027-11-19', 'Monthly', 0, 2, 1, 'FR006', M(1), '2026-12-01', '2026-12-20', { instructions: 'Custom pricing awaiting owner sign-off before first invoice.', install: { original: 750, final: 750, billed: false } }),
  S('SUB-031', 'C015', 'L061', 'PL01', '2026-03-01', '2027-02-28', 'Monthly', 1499, 2, 1, 'FR007', M(1), '2026-10-01', '2026-12-14'),
  S('SUB-032', 'C014', 'L034', 'PL07', '2026-08-01', '2027-07-31', 'Monthly', 1200, 2, 1, 'FR011', D(45), '2026-10-01', '2026-12-16', { billingGroup: '' }),
  // paused
  S('SUB-033', 'C020', 'L040', 'PL01', '2026-01-25', '2027-01-24', 'Monthly', 1299, 2, 1, 'FR002', M(1), '2026-10-25', '2026-12-25', { _pauseAfterOct: true }),
  S('SUB-034', 'C013', 'L060', 'PL01', '2026-04-01', '2027-03-31', 'Monthly', 1499, 2, 1, 'FR001', M(1), '2026-10-01', '2026-12-01', { _pauseAfterOct: true }),
  // expired
  S('SUB-035', 'C023', 'L043', 'PL01', '2025-11-01', '2026-10-31', 'Monthly', 1299, 2, 1, 'FR004', M(1), '2026-10-01', null, { _expireAfter: 'Oct' }),
  S('SUB-036', 'C025', 'L045', 'PL01', '2025-12-01', '2026-11-30', 'Monthly', 1499, 2, 1, 'FR002', M(1), '2026-10-01', null, { _expireAfter: 'Nov' }),
  S('SUB-037', 'C017', 'L037', 'PL06', '2025-08-08', '2026-09-30', 'Monthly', 2799, 3, 2, 'FR008', M(1), null, null, { status: 'Expired' }),
  S('SUB-038', 'C017', 'L037', 'PL06', '2026-10-01', '2027-09-30', 'Monthly', 2799, 3, 2, 'FR012', M(1), '2026-10-01', '2026-12-11', { setup: { original: 1500, discount: 1500, final: 0, billed: true }, instructions: 'Renewed on new contract with fragrance change.' }),
];
// Fix: Customer-D-style schedule (monthly billing, 4 bottles, every 45 days) = SUB-023; Customer-C-style (quarterly, 4 bottles, every 2 months) = SUB-010.
subscriptions.forEach((s) => {
  const c = find(customers, s.customerId); const loc = c.locations.find((l) => l.id === s.locationId);
  if (!loc) { // small customers' generated location ids
    s.locationId = c.locations[0].id;
  }
  s.employeeId = (c.locations.find((l) => l.id === s.locationId) || c.locations[0]).technician;
  s.history.push({ t: s.start, action: 'Created', detail: `Subscription created on ${s.billFreq.toLowerCase()} billing`, by: 'Anitha Nair' });
  s.history.push({ t: s.start, action: 'Activated', detail: 'Installation completed and subscription activated', by: 'Anitha Nair' });
});
// Client model: refill rate per refill (customer-specific), machine free / sold / rental, free batteries each visit.
const SOLD = ['SUB-020', 'SUB-025', 'SUB-036']; const RENTAL = ['SUB-004', 'SUB-005', 'SUB-014'];
subscriptions.forEach((s) => {
  s.billFreq = 'Monthly'; s.replaceEvery = { n: 1, unit: 'months' };
  if (s.id === 'SUB-010') s.amount = 7000; if (s.id === 'SUB-017') s.amount = 8000; if (s.id === 'SUB-030') s.amount = 1900;
  s.bottles = s.devices; // one machine = one refill per visit
  s.rate = Math.round(s.amount / s.devices / 10) * 10; s.amount = s.rate * s.bottles; s.rateHistory = [];
  s.machine = SOLD.includes(s.id) ? { mode: 'Sold', price: 3500 } : { mode: 'Free', price: 0 }; s.machineId = s.devices >= 6 ? 'MAC02' : 'MAC01'; s.rental = 0; s.maintenance = 0; s.extraBottles = 0; s.discount = 0;
  s.batteries = s.devices; s.batteryId = s.devices >= 4 ? 'BAT02' : 'BAT01'; // one free battery per machine
  s.setup = { original: 0, discount: 0, final: 0, billed: true, mode: 'Waived' }; s.install = { original: 0, final: s.id === 'SUB-030' ? 750 : 0, billed: false };
});
find(subscriptions, 'SUB-034').locationId = 'L060';
find(subscriptions, 'SUB-031').locationId = 'L061';
find(subscriptions, 'SUB-034').employeeId = 'E010';
find(subscriptions, 'SUB-031').employeeId = 'E008';
find(subscriptions, 'SUB-008').history.push({ t: '2026-06-01', action: 'Quantity changed', detail: 'Bottles 10 → 12; added 2 extra bottles at ₹520', by: 'Anitha Nair' });
find(subscriptions, 'SUB-038').history.push({ t: '2026-10-01', action: 'Fragrance changed', detail: 'Vanilla Musk → Citrus Zest on renewal', by: 'Arjun Krishnan' });

// ---- Devices (40) ----
const models = [['AeroMist 300', 'Scentech', 6500], ['AeroMist Pro HVAC', 'Scentech', 18500], ['NanoDiffuse Mini', 'Scentech', 3200], ['WallScent W2', 'AromaTek', 4200]];
const devices = []; let dn = 1;
const ownFor = (s) => {
  if (['SUB-020', 'SUB-036', 'SUB-025'].includes(s.id)) return 'Customer-owned';
  if (['SUB-022', 'SUB-029', 'SUB-034'].includes(s.id)) return 'Company-owned (free placement)';
  if (['SUB-004', 'SUB-005', 'SUB-014'].includes(s.id)) return 'Company-owned (paid rental)';
  if (['SUB-022', 'SUB-029'].includes(s.id)) return 'Deposit-based placement';
  if (s.id === 'SUB-034') return 'Ownership not yet specified';
  return 'Company-owned (free placement)';
};
for (const s of subscriptions) {
  if (s.status === 'Expired' && s.id === 'SUB-037') continue;
  const n = s.devices; // one record per machine
  for (let k = 0; k < n; k++) {
    const m = s.devices >= 6 && k === 0 ? models[1] : s.devices === 1 ? models[2] : [models[0], models[3]][k % 2];
    const id = 'DEV-' + String(dn).padStart(3, '0'); const purchased = addDays(s.start, -10);
    devices.push({ id, serial: 'SN' + (24000 + dn * 37), name: m[0], model: m[0], brand: m[1], purchased, cost: m[2], ownership: ownFor(s), customerId: s.customerId, locationId: s.locationId, subId: s.id, installed: s.start, warranty: addMonths(purchased, 24), condition: 'Good', status: 'Installed', technician: s.employeeId, deposit: ownFor(s).startsWith('Deposit') ? 2000 : 0, maint: [] });
    dn++;
  }
}
const STORE_FROM = dn; while (dn < STORE_FROM + 12) {
  const m = models[dn % 4]; const id = 'DEV-' + String(dn).padStart(3, '0');
  devices.push({ id, serial: 'SN' + (24000 + dn * 37), name: m[0], model: m[0], brand: m[1], purchased: '2026-08-20', cost: m[2], ownership: 'Company-owned (free placement)', customerId: null, locationId: null, subId: null, installed: null, warranty: '2028-08-20', condition: 'New', status: 'Available', technician: null, deposit: 0, maint: [] });
  dn++;
}
const dv = (id) => find(devices, id);
const ID = (k) => 'DEV-' + String(STORE_FROM + k).padStart(3, '0'); export const MAINT_DEV = ID(8), DMG_DEV = ID(9);
dv(MAINT_DEV).status = 'Under Maintenance'; dv(MAINT_DEV).condition = 'Fan noise'; dv(MAINT_DEV).maint.push({ date: '2026-12-02', type: 'Repair', notes: 'Fan bearing replacement in progress', by: 'E006', cost: 0 });
dv(DMG_DEV).status = 'Damaged'; dv(DMG_DEV).condition = 'Cracked reservoir'; dv(DMG_DEV).maint.push({ date: '2026-11-25', type: 'Damage report', notes: 'Dropped during transport', by: 'E007', cost: 0 });
dv(ID(10)).status = 'Reserved'; dv(ID(11)).status = 'Retired'; dv(ID(11)).condition = 'End of life';
devices.filter((d) => d.status === 'Installed').slice(0, 6).forEach((d, i) => d.maint.push({ date: addDays('2026-11-05', i * 3), type: 'Preventive', notes: 'Nozzle cleaned, timer checked', by: d.technician, cost: 0 }));

// ---- Assemble db ----
export function buildSeed() {
  const db = {
    version: 7, session: { userId: 'E001' }, books: { start: '2026-10-01', openingCash: 25000 },
    bankAccounts: [{ id: 'HDFC', name: 'HDFC Bank – Current a/c', number: 'XXXX 4821', ifsc: 'HDFC0001234', opening: 520000 }, { id: 'SBI', name: 'SBI – Savings a/c', number: 'XXXX 1093', ifsc: 'SBIN0070123', opening: 130000 }],
    transfers: [],
    employees: JSON.parse(JSON.stringify(employees)), customers: JSON.parse(JSON.stringify(customers)), plans: JSON.parse(JSON.stringify(plans)), products: JSON.parse(JSON.stringify(products)), suppliers: JSON.parse(JSON.stringify(suppliers)),
    subscriptions: JSON.parse(JSON.stringify(subscriptions)), devices: JSON.parse(JSON.stringify(devices)),
    invoices: [], payments: [], billed: {}, billingRuns: [], jobs: [], movements: [], expenses: [], enquiries: [], followups: [], quotations: [], tasks: [], attendance: [], notifications: [], outbox: [], audit: [], pos: [],
    settings: {
      company: { name: 'Aera Bengaluru', legal: 'Aera Consumer Products', address: '2nd Floor, 100 Feet Road, Indiranagar, Bengaluru 560038', phone: '+91 80 4000 1234', email: 'accounts@aerabengaluru-demo.in', gstin: '29AAXCD1234Q1Z0', stateCode: '29', upiId: 'aerabengaluru@hdfcbank', bankLine: 'HDFC Bank · A/c XXXX 4821 · IFSC HDFC0001234', footer: 'Thank you for choosing Aera Consumer Products. This is a computer-generated invoice.', logo: 'AB' },
      hsn: { refill: '3307', machine: '8424', service: '9987' },
      billing: { prefix: 'INV', nextNumber: 101, currency: 'INR', terms: 15, taxDefault: 'GST 18%', autoBilling: true, runDay: 1, requireApproval: true, consolidationDefault: 'Separate', reminders: [{ key: '-7', label: '7 days before due', on: true }, { key: '-3', label: '3 days before due', on: true }, { key: '0', label: 'On due date', on: true }, { key: '3', label: '3 days overdue', on: true }, { key: '7', label: '7 days overdue', on: true }] },
      subscription: { billFreq: 'Monthly', replaceEvery: 30, setupFee: 1500, status: 'Draft' },
      device: { ownership: 'Ownership not yet specified', categories: ['Standalone diffuser', 'HVAC diffuser', 'Wall unit'], models: models.map((m) => m[0]), maintenanceDays: 90 },
      inventory: { valuation: 'Weighted average', lowStock: 'Per-product minimum', categories: ['Fresh', 'Floral', 'Woody', 'Herbal', 'Oriental', 'Gourmand', 'Fruity', 'Neutral', 'Citrus', 'Spice', 'Tropical'] },
    },
    roles: {
      'Owner / Super Admin': { dashboard: 'full', crm: 'full', subscriptions: 'full', operations: 'full', devices: 'full', inventory: 'full', finance: 'full', team: 'full', analytics: 'full', admin: 'full', salary: 'full' },
      Manager: { dashboard: 'full', crm: 'full', subscriptions: 'full', operations: 'full', devices: 'full', inventory: 'full', finance: 'view', team: 'full', analytics: 'full', admin: 'view', salary: 'none' },
      Accountant: { dashboard: 'full', crm: 'view', subscriptions: 'view', operations: 'none', devices: 'none', inventory: 'view', finance: 'full', team: 'none', analytics: 'full', admin: 'none', salary: 'view' },
      'Sales Employee': { dashboard: 'view', crm: 'full', subscriptions: 'view', operations: 'none', devices: 'none', inventory: 'none', finance: 'none', team: 'none', analytics: 'none', admin: 'none', salary: 'none' },
      'Field Technician': { dashboard: 'none', crm: 'none', subscriptions: 'none', operations: 'own', devices: 'view', inventory: 'none', finance: 'none', team: 'none', analytics: 'none', admin: 'none', salary: 'none' },
    },
    // Imported pre-system monthly totals (Jun–Sep 2026) for trend charts. Sample data.
    legacy: [
      { m: '2026-06', billed: 214800, collected: 198400, customers: 18, subs: 27, bottles: 112, newCustomers: 1 },
      { m: '2026-07', billed: 221300, collected: 209900, customers: 18, subs: 28, bottles: 118, newCustomers: 0 },
      { m: '2026-08', billed: 226900, collected: 214200, customers: 19, subs: 30, bottles: 121, newCustomers: 1 },
      { m: '2026-09', billed: 231700, collected: 220500, customers: 21, subs: 31, bottles: 124, newCustomers: 1 },
    ],
  };
  // ---- Renewal visits Oct → today (bill raised at each visit; payment collected now or later) ----
  const STYLE = { C001: 'lump', C002: 'together', C003: 'credit', C004: 'credit', C005: 'credit', C006: 'credit', C008: 'credit', C009: 'credit', C010: 'credit', C011: 'advance', C013: 'part', C019: 'razor', C022: 'owing' };
  const DELAY = [0, 0, 0, 1, 0, 0, 3, 0, 0, 8, 0, 0, 2, 0, 0, 10, 0, 0, 5]; let di = 0;
  const RATE_UP = { C004: 1.1, C013: 1.08, C018: 1.06 };
  const late = [];
  const doVisit = (s, due, type, extra = {}) => {
    const c = find(db.customers, s.customerId); const st = STYLE[c.id] || 'visit';
    let doneOn = addDays(due, DELAY[di++ % DELAY.length]); if (doneOn >= TODAY) return false;
    if (due < '2026-12-01' && doneOn > '2026-11-30') doneOn = '2026-11-30';
    db._clock = doneOn + ' 11:30';
    const job = newJob(db, { type, customerId: s.customerId, locationId: s.locationId, subId: s.id, date: due, dueDate: due, expected: s.bottles, employeeId: s.employeeId, status: 'In Progress', priority: 'Normal', notes: '', deviceIds: extra.deviceIds });
    let rate = s.rate; const up = RATE_UP[c.id]; if (up && due >= '2026-11-01' && !s.rateHistory.length) rate = Math.round((s.rate * up) / 10) * 10;
    const qty = s.devices; const total = Math.round(qty * rate * (1 + (c.billing.tax === 'Exempt' ? 0 : 0.18)) * 100) / 100;
    const visitPay = st === 'visit' ? total : st === 'part' ? Math.round(total * 0.5) : st === 'advance' && due < '2026-11-01' ? 6000 : st === 'razor' && due < '2026-11-01' ? total : 0;
    completeVisit(db, job, { date: doneOn, qty, rate, updateRate: rate !== s.rate, productId: s.fragranceId, batteries: s.batteries, batteryId: s.batteryId, confirmation: c.locations.find((l) => l.id === s.locationId)?.contact || c.contact, payMode: visitPay ? 'Paid' : 'Not paid', payAmount: visitPay, method: st === 'advance' ? 'UPI' : di % 3 ? 'Cash' : 'UPI', reference: di % 3 ? '' : 'UPI/' + (330000000 + di * 7919) });
    if (doneOn > due) late.push(job.id);
    return true;
  };
  for (const s of db.subscriptions) {
    if (s.id === 'SUB-037') continue;
    let k = 0; let due = s.start; while (due < '2026-10-01') { k++; due = addMonths(s.start, k); }
    const stopAfter = s._pauseAfterOct || s._expireAfter === 'Oct' ? '2026-10-31' : s._expireAfter === 'Nov' ? '2026-11-30' : '2099-12-31';
    let next = null;
    for (; due <= '2026-12-31'; k++, due = addMonths(s.start, k)) {
      if (due > stopAfter) break;
      if (s.id === 'SUB-030' && due === s.start) { s.status = 'Pending Installation'; doVisit(s, due, 'Installation'); continue; }
      const type = ['SUB-020', 'SUB-029'].includes(s.id) && due === s.start ? 'Installation' : 'Renewal';
      if (due >= '2026-12-01' && (due >= TODAY || +s.id.slice(4) % 4 === 0)) { next = due; break; }
      if (!doVisit(s, due, type, {})) { next = due; break; }
      next = addMonths(s.start, k + 1);
    }
    s.nextReplace = next && next <= '2026-12-31' ? next : next;
    if (s._pauseAfterOct) { s.status = 'Paused'; s.nextReplace = null; s.history.push({ t: '2026-10-28', action: 'Paused', detail: s.customerId === 'C008' ? 'School vacation pause' : s.customerId === 'C006' ? 'Outlet renovation' : 'Customer requested pause', by: 'Anitha Nair' }); }
    if (s._expireAfter) { s.status = 'Expired'; s.nextReplace = null; s.history.push({ t: s.end, action: 'Expired', detail: 'Contract ended', by: 'System' }); }
    delete s._pauseAfterOct; delete s._expireAfter;
  }
  // ---- Opening dues brought forward at books start (sample) ----
  for (const [cid, amt] of [['C003', 18500], ['C013', 2400], ['C025', 1200]]) db.invoices.push({ id: 'OB-' + cid, number: 'OB-' + cid, isOpening: true, customerId: cid, mode: 'Opening', date: db.books.start, due: db.books.start, lines: [{ kind: 'Opening', desc: 'Opening balance brought forward', qty: 1, rate: amt, amount: amt, hsn: '' }], subPeriods: [], subtotal: amt, discount: 0, taxRate: 0, tax: 0, total: amt, currency: 'INR', taxType: 'None', state: 'final', credits: [], reminders: [], sent: [], history: [{ t: db.books.start, msg: 'Opening balance from previous records' }] });
  // ---- Later customer payments: lump sums, two bills paid together, part payments ----
  const open = (cid, before) => db.invoices.filter((i) => i.customerId === cid && i.date <= before && invBalance(db, i) > 0.5).sort((a, b) => a.date.localeCompare(b.date));
  const payLater = (cid, date, filterBefore, method = 'Bank Transfer', status = 'Verified', portion = 1) => { const list = open(cid, filterBefore); if (!list.length) return; db._clock = date + ' 15:00'; const allocs = list.map((i) => ({ invoiceId: i.id, amount: Math.round(invBalance(db, i) * portion * 100) / 100 })); recordPayment(db, { customerId: cid, amount: Math.round(allocs.reduce((a, x) => a + x.amount, 0) * 100) / 100, method, reference: method === 'Razorpay' ? 'pay_RZ' + cid.slice(1) + 'KX' : 'NEFT/' + (88000 + +cid.slice(1) * 31), date, status, allocations: allocs, notes: allocs.length > 1 ? `Paid ${allocs.length} bills together` : '' }); };
  payLater('C001', '2026-11-20', '2026-10-31');                // all three sites' October bills in one transfer
  payLater('C002', '2026-12-03', '2026-11-30');                // October + November paid together
  for (const c of ['C003', 'C005', 'C006', 'C009']) payLater(c, '2026-11-18', '2026-10-31');
  for (const c of ['C006', 'C010']) payLater(c, '2026-12-05', '2026-11-30');
  payLater('C004', '2026-11-25', '2026-10-31'); payLater('C004', '2026-12-02', '2026-11-30', 'Bank Transfer', 'Verified', 0.5);
  payLater('C010', '2026-11-15', '2026-10-31'); payLater('C008', '2026-11-10', '2026-10-31');
  payLater('C019', '2026-12-05', '2026-11-30', 'Razorpay', 'Pending Verification');
  payLater('C009', '2026-12-06', '2026-11-30', 'Cheque', 'Pending Verification');
  { const chq = db.payments.find((p) => p.customerId === 'C009' && p.method === 'Cheque'); if (chq) { chq.chequeNo = '204518'; chq.reference = 'Cheque 204518 · Federal Bank'; } }
  { const c5 = db.payments.find((p) => p.customerId === 'C005'); if (c5) { c5.method = 'Cheque'; c5.chequeNo = '088231'; c5.reference = 'Cheque 088231'; c5.clearedOn = addDays(c5.date, 3); } }
  // C022 pays ₹50 short and the balance is settled as a discount; C025's old dues written off
  { const inv = open('C022', '2026-11-30')[0]; if (inv) { const bal = invBalance(db, inv); db._clock = '2026-12-05 12:00'; recordPayment(db, { customerId: 'C022', amount: Math.round(bal - 50), method: 'UPI', reference: 'UPI/339912345', date: '2026-12-05', status: 'Verified', allocations: [{ invoiceId: inv.id, amount: Math.round(bal - 50) }], notes: '' }); const rest = Math.round(invBalance(db, inv) * 100) / 100; inv.credits.push({ id: 'CN-0001', kind: 'discount', date: '2026-12-05', amount: rest, reason: 'Settlement discount' }); inv.history.push({ t: '2026-12-05', msg: `Balance ₹${rest} settled as discount` }); } }
  { const ob = find(db.invoices, 'OB-C025'); ob.credits.push({ id: 'WO-0001', kind: 'writeoff', date: '2026-11-30', amount: 1200, reason: 'Customer closed; not recoverable' }); ob.history.push({ t: '2026-11-30', msg: 'Written off as bad debt ₹1,200' }); }
  for (const p of db.payments) if (p.method !== 'Cash') p.bankId = p.method === 'UPI' ? 'SBI' : 'HDFC';
  db.transfers = [
    { id: 'TRF-001', date: '2026-10-31', from: 'CASH', to: 'HDFC', amount: 30000, note: 'Cash deposited (October collections)' },
    { id: 'TRF-002', date: '2026-11-28', from: 'HDFC', to: 'CASH', amount: 10000, note: 'Cash withdrawn for petty expenses' },
    { id: 'TRF-003', date: '2026-11-30', from: 'CASH', to: 'HDFC', amount: 35000, note: 'Cash deposited (November collections)' },
    { id: 'TRF-004', date: '2026-12-01', from: 'SBI', to: 'HDFC', amount: 60000, note: 'Moved UPI collections to current a/c' },
  ];
  // C011 paid ₹6,000 in advance at installation; apply it to the November bill
  for (const inv of open('C011', '2026-12-31')) { const adv = db.payments.find((p) => p.customerId === 'C011' && p.status === 'Verified' && payUnallocated(p) > 0); if (adv) adv.allocations.push({ invoiceId: inv.id, amount: Math.min(payUnallocated(adv), invBalance(db, inv)) }); }
  // opening stock was enough for the period (keep two fragrances low to show alerts)
  for (const p of db.products) if (p.stock < p.min + 8 && !['FR006', 'FR015'].includes(p.id)) p.stock = p.min + 12 + (p.stock > 0 ? p.stock : 0);
  // ---- December: renewal jobs due this month (overdue ones are past their date) ----
  db._clock = '2026-12-01 06:00';
  ensureRenewalJobs(db, '2026-12-31');
  const dec = db.jobs.filter((j) => j.type === 'Renewal' && j.status !== 'Completed' && j.dueDate < TODAY).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  if (dec[0]) { const f = dec[0]; db.jobs.unshift({ ...f, id: 'JOB-' + String(db.jobs.length + 1).padStart(4, '0'), date: '2026-12-04', status: 'Failed Visit', failReason: 'Shop closed; owner travelling', log: [{ t: '2026-12-04', msg: 'Failed visit: shop closed. Rescheduled to 09 Dec.' }] }); f.status = 'Rescheduled'; f.date = '2026-12-09'; f.notes = 'Rescheduled after failed visit on 4 Dec'; }
  for (const j of db.jobs.filter((x) => x.customerId === 'C003' && x.status === 'Assigned')) { j.status = 'Scheduled'; j.employeeId = null; }
  const tj = db.jobs.find((j) => j.type === 'Renewal' && j.dueDate === TODAY && j.status === 'Assigned'); if (tj) { tj.status = 'In Progress'; tj.log.push({ t: TODAY + ' 10:12', msg: 'Started · arrival recorded' }); }
  // maintenance job + device recovery for expired company-owned device

  // ---- Stock movements: purchases + adjustments ----
  const mv = [
    ['FR001', 60, 'Purchase receipt', '2026-11-04', 'PO-0001 received'], ['FR007', 48, 'Purchase receipt', '2026-11-04', 'PO-0001 received'], ['FR010', 40, 'Purchase receipt', '2026-11-04', 'PO-0001 received'],
    ['FR003', 30, 'Purchase receipt', '2026-11-12', 'PO-0003 received'], ['FR013', 20, 'Purchase receipt', '2026-11-12', 'PO-0003 received'],
    ['FR002', -2, 'Damaged stock', '2026-11-16', 'Leaking caps in carton'], ['FR009', 3, 'Customer return', '2026-11-21', 'Unused bottles returned by Fitzone'], ['FR006', -1, 'Stock adjustment', '2026-11-30', 'Month-end count variance'],
  ];
  mv.forEach(([productId, qty, type, date, notes]) => db.movements.push({ id: '', productId, qty, type, jobId: '', customerId: '', employeeId: 'E002', date, notes }));
  db.movements.sort((a, b) => b.date.localeCompare(a.date));
  db.movements.forEach((m, i) => (m.id = 'SM-' + String(db.movements.length - i).padStart(4, '0')));

  // Purchases: machines, refills, batteries — on credit or cash
  db.pos = [
    { id: 'PO-0001', supplierId: 'SUP01', billNo: 'AEI/2611/0412', date: '2026-11-04', received: '2026-11-04', payMode: 'Credit', items: [{ kind: 'Refill', productId: 'FR001', qty: 60, cost: 260 }, { kind: 'Refill', productId: 'FR007', qty: 48, cost: 300 }, { kind: 'Refill', productId: 'FR010', qty: 40, cost: 240 }], status: 'Received', payments: [{ date: '2026-11-25', amount: 46728, method: 'Bank' }], notes: '' },
    { id: 'PO-0002', supplierId: 'SUP04', billNo: 'SPS-8812', date: '2026-11-08', received: '2026-11-08', payMode: 'Cash', items: [{ kind: 'Battery', productId: 'BAT01', qty: 120, cost: 40 }], status: 'Received', payments: [{ date: '2026-11-08', amount: 5664, method: 'Cash' }], notes: 'Bought over the counter' },
    { id: 'PO-0003', supplierId: 'SUP02', billNo: 'KEO/1123', date: '2026-11-12', received: '2026-11-12', payMode: 'Credit', items: [{ kind: 'Refill', productId: 'FR003', qty: 30, cost: 390 }, { kind: 'Refill', productId: 'FR013', qty: 20, cost: 350 }], status: 'Received', payments: [{ date: '2026-11-22', amount: 9000, method: 'Bank' }], notes: 'Part payment made' },
    { id: 'PO-0004', supplierId: 'SUP03', billNo: 'SCT-INV-2290', date: '2026-12-02', received: '2026-12-02', payMode: 'Credit', items: [{ kind: 'Machine', productId: 'MAC01', qty: 4, cost: 4200 }], status: 'Received', payments: [], notes: '4 machines for new installations' },
    { id: 'OB-SUP05', isOpening: true, supplierId: 'SUP05', billNo: 'Opening balance', date: '2026-10-01', received: '2026-10-01', payMode: 'Credit', items: [], openingAmount: 12000, status: 'Received', payments: [{ date: '2026-11-15', amount: 7000, method: 'Bank', bankId: 'HDFC' }], notes: 'Owed before books start' },
    { id: 'PO-0005', supplierId: 'SUP05', billNo: '', date: '2026-12-03', received: null, payMode: 'Credit', items: [{ kind: 'Refill', productId: 'FR006', qty: 24, cost: 420 }, { kind: 'Refill', productId: 'FR008', qty: 30, cost: 290 }], status: 'Ordered', payments: [], notes: 'Urgent: Oud Noir low' },
  ];
  db.devices = [];
  for (const pm of [['BAT01', 120, '2026-11-08', 'PO-0002 received'], ['MAC01', 4, '2026-12-02', 'PO-0004 received']]) db.movements.push({ id: '', productId: pm[0], qty: pm[1], type: 'Purchase receipt', jobId: '', customerId: '', employeeId: 'E002', date: pm[2], notes: pm[3] });
  db.movements.sort((a, b) => b.date.localeCompare(a.date)); db.movements.forEach((m, i) => (m.id = 'SM-' + String(db.movements.length - i).padStart(4, '0')));
  // ---- Payroll: October & November paid; one salary advance being recovered ----
  db.advances = [{ id: 'ADV-001', employeeId: 'E010', date: '2026-11-10', amount: 5000, method: 'Cash', reason: 'Family function', recoverPerMonth: 2500 }];
  db.payroll = ['2026-10', '2026-11'].map((m) => ({ id: 'PR-' + m, month: m, status: 'Paid', paidOn: m === '2026-10' ? '2026-10-31' : '2026-11-30', method: 'Bank', lines: db.employees.filter((e) => e.salary > 0).map((e) => { const rec = m === '2026-11' && e.id === 'E010' ? 2500 : 0; const lopDays = m === '2026-11' && e.id === 'E007' ? 1 : 0; const lop = Math.round((e.salary / 30) * lopDays); return { employeeId: e.id, salary: e.salary, days: 30, lopDays, lop, bonus: 0, advance: rec, other: 0, net: e.salary - lop - rec }; }) }));

  // ---- Expenses ----
  const ex = [
    ['Office rent – October', 30000, 'Office Rent', '2026-10-01', 'E002', 'Approved'], ['KSEB electricity – Sep', 3640, 'Utilities', '2026-10-09', 'E003', 'Approved'], ['Fuel – Kochi routes', 4200, 'Fuel', '2026-10-15', 'E006', 'Approved'],
    ['Google Ads – October', 5000, 'Marketing', '2026-10-18', 'E004', 'Approved'], ['Fuel – Malabar & Kottayam', 3900, 'Fuel', '2026-10-24', 'E010', 'Approved'], ['Internet & phones', 2400, 'Utilities', '2026-10-28', 'E003', 'Approved'],
    ['Fuel – Kochi east route', 1850, 'Fuel', '2026-11-03', 'E007', 'Approved'], ['Office rent – November', 30000, 'Office Rent', '2026-11-01', 'E002', 'Approved'], ['Fuel – Malabar visit', 2400, 'Fuel', '2026-11-08', 'E010', 'Approved'],
    ['KSEB electricity', 3820, 'Utilities', '2026-11-10', 'E003', 'Approved'], ['Instagram promotion – Nov', 6000, 'Marketing', '2026-11-12', 'E004', 'Approved'], ['Bus & auto – Technopark', 640, 'Travel', '2026-11-14', 'E008', 'Approved'],
    ['Diffuser spare nozzles', 2200, 'Maintenance', '2026-11-18', 'E006', 'Approved'], ['Fuel – Munnar trip', 3100, 'Fuel', '2026-11-20', 'E009', 'Approved'],
    ['Lunch during hospital audit', 780, 'Employee Expenses', '2026-11-26', 'E009', 'Rejected'], ['Office rent – December', 30000, 'Office Rent', '2026-12-01', 'E002', 'Approved'],
    ['Fuel – Kakkanad', 1450, 'Fuel', '2026-12-03', 'E007', 'Approved'], ['Toll & parking – Kozhikode', 520, 'Travel', '2026-12-04', 'E010', 'Approved'], ['Printed brochures', 4800, 'Marketing', '2026-12-05', 'E005', 'Approved'], ['Diffuser spare parts', 650, 'Maintenance', '2026-12-06', 'E006', 'Approved'],
  ];
  db.expenses = ex.map(([title, amount, category, date, employeeId, status], i) => ({ id: 'EXP-' + String(i + 1).padStart(3, '0'), title, amount, category, date, employeeId, status, desc: '', receipt: i % 3 !== 2 ? 'receipt_' + (i + 1) + '.jpg' : '', customerId: '', jobId: '', office: 'Bengaluru HQ' }));
  db.expenses.reverse();

  // ---- Enquiries ----
  const en = [
    ['Oceanic Seafoods', 'Restaurant', 'Thomas Mathai', 'Kakkanad, Kochi', 'Website', 'New', 'E004', '2026-12-06', 3500],
    ['Hilltop Residency', 'Residential', 'Sunitha Raj', 'Vattiyoorkavu, TVM', 'Instagram', 'Contacted', 'E005', '2026-12-02', 1499],
    ['Royal Palms Convention Centre', 'Business', 'Abdul Kader', 'Kozhikode', 'Referral', 'Site Visit Required', 'E004', '2026-11-29', 14000],
    ['Nest Co-living', 'Business', 'Vivek Menon', 'Kalamassery, Kochi', 'Google search', 'Site Visit Completed', 'E004', '2026-11-24', 6500],
    ['Amrita Ayurveda Clinic', 'Hospital / Clinic', 'Dr. Haritha', 'Kollam', 'Referral', 'Quotation Sent', 'E005', '2026-11-20', 4200],
    ['Brew Lab Coffee Roasters', 'Restaurant', 'Kevin D’Souza', 'Fort Kochi', 'Walk-in', 'Negotiation', 'E004', '2026-11-15', 2999],
    ['Skyline Apartments Assn.', 'Residential', 'Secretary', 'Edappally, Kochi', 'Website', 'Converted', 'E004', '2026-10-28', 8000],
    ['Bodhi Yoga Studio', 'Business', 'Ananya', 'Thrissur', 'Instagram', 'Lost', 'E004', '2026-10-21', 1999],
    ['Classic Motors Showroom', 'Retail', 'Prasanth', 'Kottayam', 'Direct sales', 'New', 'E005', '2026-12-07', 5500],
    ['Little Petals Play School', 'Other', 'Mrs. Jaya', 'Pattom, TVM', 'Referral', 'Contacted', 'E005', '2026-12-04', 2499],
  ];
  db.enquiries = en.map(([name, type, contact, location, source, stage, assigned, created, value], i) => ({ id: 'ENQ-' + String(i + 1).padStart(3, '0'), name, type, contact, phone: `+91 9${(745001234 + i * 4421).toString().slice(0, 4)} ${String(30000 + i * 1777).slice(0, 5)}`, email: '', location, source, stage, assigned, created, value, followUp: stage === 'Converted' || stage === 'Lost' ? null : addDays(TODAY, (i % 4) - 1), notes: stage === 'Lost' ? [{ t: '2026-10-30', by: 'Arjun Krishnan', text: 'Chose a cheaper local vendor.' }] : [{ t: created, by: 'System', text: `Enquiry captured via ${source}` }], calls: [], lostReason: stage === 'Lost' ? 'Price' : '' }));
  db.enquiries[2].notes.push({ t: '2026-12-01', by: 'Arjun Krishnan', text: 'Banquet hall 8,000 sq ft. Needs 2 HVAC units.' });
  db.enquiries[5].calls.push({ t: '2026-12-03', by: 'Arjun Krishnan', outcome: 'Interested', text: 'Asked for 10% discount on setup.' });

  db.followups = [
    { id: 'FU-001', ref: 'ENQ-002', refType: 'enquiry', title: 'Call back Hilltop Residency', date: '2026-12-07', type: 'Call', assigned: 'E005', done: false, notes: '' },
    { id: 'FU-002', ref: 'ENQ-003', refType: 'enquiry', title: 'Site visit – Royal Palms', date: '2026-12-08', type: 'Site visit', assigned: 'E004', done: false, notes: 'Carry HVAC unit sample' },
    { id: 'FU-003', ref: 'ENQ-005', refType: 'enquiry', title: 'Quotation follow-up – Amrita Ayurveda', date: '2026-12-05', type: 'Call', assigned: 'E005', done: false, notes: '' },
    { id: 'FU-004', ref: 'ENQ-006', refType: 'enquiry', title: 'Negotiate setup discount – Brew Lab', date: '2026-12-09', type: 'Meeting', assigned: 'E004', done: false, notes: '' },
    { id: 'FU-005', ref: 'C001', refType: 'customer', title: 'Renewal discussion – ABC Technologies', date: '2026-12-10', type: 'Meeting', assigned: 'E004', done: false, notes: 'Contract runs to 30 Jun; discuss adding a 4th site' },
    { id: 'FU-006', ref: 'C022', refType: 'customer', title: 'Payment reminder call – Glow Salon', date: '2026-12-04', type: 'Call', assigned: 'E003', done: true, notes: 'Promised payment by 10 Dec' },
    { id: 'FU-007', ref: 'C012', refType: 'customer', title: 'Renewal call – Priya Varghese', date: '2026-12-07', type: 'Call', assigned: 'E004', done: false, notes: '' },
    { id: 'FU-008', ref: 'ENQ-010', refType: 'enquiry', title: 'Send brochure – Little Petals', date: '2026-12-06', type: 'WhatsApp', assigned: 'E005', done: false, notes: '' },
  ];

  db.quotations = [
    { id: 'QT-0001', number: 'QT-2026-0001', customerId: 'C001', enquiryId: '', locationId: 'L003', planId: 'PL07', fragranceId: 'FR005', devices: 1, bottles: 2, monthly: 2000, setup: 1500, setupDiscount: 1500, install: 0, discount: 0, taxRate: 18, validTill: '2025-12-31', terms: 'Monthly billing. Replacement every month. Device remains company property.', status: 'Converted', date: '2025-12-12', subId: 'SUB-003', history: [{ t: '2025-12-12', msg: 'Created' }, { t: '2025-12-15', msg: 'Approved by customer' }, { t: '2025-12-20', msg: 'Converted to SUB-003' }], version: 1 },
    { id: 'QT-0002', number: 'QT-2026-0002', customerId: 'C024', enquiryId: '', locationId: 'L044', planId: 'PL07', fragranceId: 'FR006', devices: 1, bottles: 2, monthly: 1899, setup: 1500, setupDiscount: 750, install: 750, discount: 0, taxRate: 18, validTill: '2026-12-15', terms: 'Price subject to owner approval for custom fragrance.', status: 'Approved', date: '2026-11-15', history: [{ t: '2026-11-15', msg: 'Created' }, { t: '2026-11-16', msg: 'Sent via WhatsApp (simulated)' }, { t: '2026-11-18', msg: 'Approved by customer' }], version: 2 },
    { id: 'QT-0003', number: 'QT-2026-0003', customerId: '', enquiryId: 'ENQ-005', prospect: 'Amrita Ayurveda Clinic', locationId: '', planId: 'PL05', fragranceId: 'FR010', devices: 2, bottles: 3, monthly: 4200, setup: 3000, setupDiscount: 1000, install: 0, discount: 200, taxRate: 18, validTill: '2026-12-20', terms: 'Monthly billing, replacement every 30 days.', status: 'Sent', date: '2026-11-21', history: [{ t: '2026-11-21', msg: 'Created' }, { t: '2026-11-21', msg: 'Sent via Email (simulated)' }], version: 1 },
    { id: 'QT-0004', number: 'QT-2026-0004', customerId: '', enquiryId: 'ENQ-006', prospect: 'Brew Lab Coffee Roasters', locationId: '', planId: 'PL06', fragranceId: 'FR008', devices: 2, bottles: 4, monthly: 2999, setup: 1500, setupDiscount: 0, install: 0, discount: 0, taxRate: 18, validTill: '2026-12-25', terms: 'Replacement every 45 days.', status: 'Draft', date: '2026-12-03', history: [{ t: '2026-12-03', msg: 'Created' }], version: 1 },
    { id: 'QT-0005', number: 'QT-2026-0005', customerId: '', enquiryId: 'ENQ-008', prospect: 'Bodhi Yoga Studio', locationId: '', planId: 'PL01', fragranceId: 'FR002', devices: 1, bottles: 2, monthly: 1999, setup: 999, setupDiscount: 0, install: 0, discount: 0, taxRate: 18, validTill: '2026-11-15', terms: '', status: 'Rejected', date: '2026-10-25', history: [{ t: '2026-10-25', msg: 'Created' }, { t: '2026-10-30', msg: 'Rejected: price' }], version: 1 },
  ];

  db.tasks = [
    ['Collect GST certificate from Westbay', 'E005', '2026-12-09', 'To do', 'Normal', 'C005'], ['Prepare renewal quote for ABC Technologies', 'E004', '2026-12-10', 'In progress', 'High', 'C001'],
    ['Reconcile November UPI collections', 'E003', '2026-12-08', 'In progress', 'High', ''], ['Approve PO-0004 (Fresh Linen low)', 'E002', '2026-12-08', 'To do', 'High', 'PO-0004'],
    ['Assign technician for Sunrise hospital jobs', 'E002', '2026-12-07', 'To do', 'High', 'C003'], ['Check spare machines in store', 'E006', '2026-12-12', 'To do', 'Normal', ''],
    ['Follow up Glow Salon overdue invoice', 'E003', '2026-12-10', 'To do', 'Normal', 'C022'], ['Update service instructions for Malabar Grand', 'E010', '2026-12-11', 'Done', 'Low', 'C002'],
    ['Monthly van stock count', 'E007', '2026-12-31', 'To do', 'Normal', ''], ['Train Rahul on HVAC diffuser servicing', 'E006', '2026-12-15', 'To do', 'Low', ''],
  ].map(([title, assignee, due, status, priority, related], i) => ({ id: 'TSK-' + String(i + 1).padStart(3, '0'), title, assignee, due, status, priority, related }));

  // Attendance: last 14 days
  for (let i = 13; i >= 0; i--) {
    const d = addDays(TODAY, -i); const wd = new Date(d + 'T00:00:00Z').getUTCDay();
    for (const e of db.employees) {
      let status = wd === 0 ? 'Weekly off' : 'Present';
      if (wd !== 0 && R() < 0.06) status = 'Leave'; if (wd !== 0 && R() < 0.04) status = 'Half day';
      if (i === 0 && wd !== 0) status = e.id === 'E009' ? 'Leave' : 'Present';
      db.attendance.push({ date: d, employeeId: e.id, status, in: status === 'Present' || status === 'Half day' ? `09:${String(Math.floor(R() * 30)).padStart(2, '0')}` : '', out: status === 'Present' ? (i === 0 ? '' : `18:${String(Math.floor(R() * 40)).padStart(2, '0')}`) : status === 'Half day' ? '13:30' : '' });
    }
  }

  db.notifications = [
    ['New enquiry', 'New enquiry: Classic Motors Showroom', 'Retail · Kottayam · via Direct sales', '2026-12-07 09:42', 'enquiries'],
    ['Payment received', '₹4,718.82 from Fitzone Gym', 'Razorpay · Pending verification', '2026-12-05 19:10', 'payments'],
    ['Replacement due', '6 replacement jobs due today', 'Kochi, Kottayam, Kozhikode', '2026-12-07 07:00', 'replacement-jobs'],
    ['Low stock', 'Fresh Linen is low', '7 left (min 15)', '2026-12-06 18:00', 'bottle-inventory'],
    ['Invoice overdue', '9 invoices overdue', 'Outstanding collections need follow-up', '2026-12-06 09:00', 'outstanding'],
    ['Subscription expiring', 'SUB-021 expires on 09 Dec', 'Priya Varghese · Home Fresh', '2026-12-05 09:00', 'renewals'],
    ['Expense approval', '4 expenses awaiting approval', 'Total ₹7,420', '2026-12-06 17:30', 'expenses'],
    ['Service assigned', 'JOB assigned to Akhil Mohan', 'Fitzone Gym · Edappally', '2026-12-04 10:15', 'service-assignments'],
    ['Follow-up reminder', 'Call back Hilltop Residency today', 'Assigned to Neha Thomas', '2026-12-07 08:00', 'follow-ups'],
  ].map(([type, title, body, date, page], i) => ({ id: 'N' + i, type, title, body, date, read: i > 4, link: { page } }));

  db.audit = [
    ['2026-12-07 09:42', 'Neha Thomas', 'Enquiry created', 'ENQ-009', 'Classic Motors Showroom'],
    ['2026-12-06 17:31', 'Rajesh Menon', 'Purchase order created', 'PO-0004', 'Aroma Essentials India · ₹20,000'],
    ['2026-12-05 19:10', 'System', 'Payment recorded', 'Razorpay webhook (simulated)', 'Fitzone Gym · pending verification'],
    ['2026-12-03 11:20', 'Anitha Nair', 'Purchase order approved', 'PO-0003', 'Fragrance World Traders'],
    ['2026-12-02 16:05', 'Rahul Das', 'Service job failed', 'JOB-0017', 'Customer not reachable'],
    ['2026-11-30 18:05', 'System', 'Service jobs generated', 'Scheduler', 'Replacement jobs up to 22 Dec'],
    ['2026-11-30 23:59', 'System', 'Subscription expired', 'SUB-036', 'Meera Krishnan'],
    
    ['2026-11-18 12:30', 'Neha Thomas', 'Quotation approved', 'QT-2026-0002', 'Pearl Optical'],
    ['2026-11-01 06:00', 'System', 'Billing run executed', 'BR-0002', 'November 2026'],
    ['2026-10-28 10:12', 'Anitha Nair', 'Subscription paused', 'SUB-016', 'School vacation'],
    ['2026-10-01 06:00', 'System', 'Billing run executed', 'BR-0001', 'October 2026'],
  ].map(([ts, user, action, entity, detail], i) => ({ id: 'AL' + String(500 - i).padStart(5, '0'), ts, user, action, entity, detail }));
  db.outbox = [];
  // Reminder delivery history on overdue invoices (simulated)
  for (const inv of db.invoices) {
    if (inv.date.startsWith('2026-11') && invBalance(db, inv) > 0) {
      inv.reminders = [{ key: '-3', date: addDays(inv.due, -3), channel: find(db.customers, inv.customerId).billing.delivery, status: 'Delivered (simulated)' }];
      if (inv.due < TODAY) inv.reminders.push({ key: '0', date: inv.due, channel: 'WhatsApp', status: 'Delivered (simulated)' });
      if (addDays(inv.due, 3) <= TODAY) inv.reminders.push({ key: '3', date: addDays(inv.due, 3), channel: 'WhatsApp', status: 'Read (simulated)' });
    }
  }
  db.billingRuns.forEach((r) => (r.logs = r.logs.map((l) => ({ ...l }))));
  delete db._clock;
  // stock: subtract seeded job usage already reflected in opening stocks (products' stock is current on-hand).
  return db;
}

// An empty company file for real use: settings, roles and a starter product list; no customers or transactions.
export function buildFresh(today) {
  const s = buildSeed(); const owner = s.employees.find((e) => e.id === 'E001');
  const empty = (k) => (Array.isArray(s[k]) ? [] : {});
  const db = {};
  for (const k of Object.keys(s)) db[k] = empty(k);
  Object.assign(db, {
    version: s.version, session: { userId: 'E001' }, books: { start: today.slice(0, 8) + '01', openingCash: 0 },
    bankAccounts: [{ id: 'BANK1', name: 'Main bank account', number: '', ifsc: '', opening: 0 }],
    employees: [{ ...owner, name: 'Owner', phone: '', email: '', salary: 0 }],
    plans: s.plans, roles: s.roles,
    products: s.products.map((p) => ({ ...p, stock: 0 })),
    settings: { ...s.settings, company: { name: 'Aera Bengaluru', legal: 'Aera Consumer Products', address: 'Bengaluru, Karnataka', phone: '', email: '', gstin: '', stateCode: '29', upiId: '', bankLine: '', footer: 'Thank you for choosing Aera Consumer Products. This is a computer-generated invoice.', logo: 'AB' }, billing: { ...s.settings.billing, nextNumber: 1 } },
  });
  return db;
}
