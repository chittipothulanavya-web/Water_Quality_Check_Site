import type { DecisionTier, PresetSample } from '../types';

export const DEFAULT_API_URL: string =
  (import.meta.env.VITE_API_URL as string | undefined)?.trim() ||
  'http://localhost:8000/predict';

export const WATER_PRESETS: PresetSample[] = [
  {
    id: 'ro',
    name: 'RO Drinking Water',
    description: 'Low-mineral purified water ideal for checking Tier 1 drinking criteria.',
    input: { temp: 26, tds: 60, ec: 120, ph: 7.0 },
  },
  {
    id: 'tap',
    name: 'Normal Tap Water',
    description: 'Typical municipal supply within moderate TDS and near-neutral pH.',
    input: { temp: 28, tds: 310, ec: 620, ph: 7.3 },
  },
  {
    id: 'borewell',
    name: 'Salty Borewell Water',
    description: 'Hard, saline groundwater testing irrigation and utility tiers.',
    input: { temp: 29, tds: 1250, ec: 2200, ph: 8.1 },
  },
  {
    id: 'pond',
    name: 'Low-DO / Pond Water',
    description: 'Warm surface water with elevated dissolved solids and bio-load risk.',
    input: { temp: 31, tds: 750, ec: 1400, ph: 6.3 },
  },
  {
    id: 'industrial',
    name: 'Extreme Acidic / Industrial Waste',
    description: 'Hazardous effluent expected to trigger immediate RED UNUSABLE lock.',
    input: { temp: 34, tds: 4200, ec: 6800, ph: 3.8 },
  },
];

export const DECISION_LADDER: DecisionTier[] = [
  {
    tier: 0,
    name: 'UNUSABLE',
    led: 'RED',
    rule: 'Extreme hazard: pH < 4.5 or > 10.5, EC > 5000, TDS > 3500, or (DO < 1.5 & Fecal > 5000)',
  },
  {
    tier: 1,
    name: 'Drinking & Cooking',
    led: 'GREEN',
    rule: '6.5≤pH≤8.5, TDS≤500, EC≤1000, Cl⁻≤250, Hard≤300, Alk≤200, Turb≤5, DO≥5, Fecal<10',
  },
  {
    tier: 2,
    name: 'Bathing & Laundry',
    led: 'YELLOW',
    rule: '6.0≤pH≤9.0, TDS≤1200, Hardness≤450, Fecal Coliform<500',
  },
  {
    tier: 3,
    name: 'Kitchen Garden / Drip Irrigation',
    led: 'YELLOW',
    rule: '6.0≤pH≤8.5, EC≤750, Cl⁻≤200, Turbidity≤10, Fecal Coliform<500',
  },
  {
    tier: 4,
    name: 'Vehicle Wash',
    led: 'YELLOW',
    rule: '6.0≤pH≤9.0, TDS≤1200, Cl⁻≤350, Turbidity≤10, Fecal Coliform<1000',
  },
  {
    tier: 5,
    name: 'Livestock / Poultry',
    led: 'YELLOW',
    rule: '6.0≤pH≤9.0, TDS≤1500, Fecal Coliform<500',
  },
  {
    tier: 6,
    name: 'Aquaculture / Fish Farming',
    led: 'YELLOW',
    rule: '6.5≤pH≤8.5, DO≥5.0, 20≤Temp≤32°C, EC≤1500, Fecal Coliform<1000',
  },
  {
    tier: 7,
    name: 'Field Agriculture',
    led: 'YELLOW',
    rule: '5.5≤pH≤9.0, EC≤2250, TDS≤1600, Cl⁻≤600, Fecal Coliform<2000',
  },
  {
    tier: 8,
    name: 'Construction & Concrete Curing',
    led: 'YELLOW',
    rule: '6.0≤pH≤9.0, TDS≤2000, Cl⁻≤500',
  },
  {
    tier: 9,
    name: 'Industrial Cooling',
    led: 'YELLOW',
    rule: '6.5≤pH≤8.5, TDS≤2000, Cl⁻≤500',
  },
  {
    tier: 10,
    name: 'Toilet Flushing & Floor Wash',
    led: 'YELLOW',
    rule: '5.5≤pH≤9.5, TDS≤3000, Fecal Coliform<5000',
  },
  {
    tier: 11,
    name: 'Dust Control & Fire Fighting',
    led: 'YELLOW',
    rule: '5.5≤pH≤9.5, TDS≤3500',
  },
  {
    tier: 12,
    name: 'UNUSABLE',
    led: 'RED',
    rule: 'Fallback: Does not safely satisfy any reuse tier threshold.',
  },
];

export const HARDWARE_PINOUT = [
  { component: 'DS18B20 Temp Probe', pin: 'D2', role: '1-Wire Digital Sensor (Temp °C)' },
  { component: 'Analog pH Sensor', pin: 'A0', role: 'Analog Input (0–14 pH)' },
  { component: 'Analog TDS Sensor', pin: 'A1', role: 'Analog Input (TDS ppm, EC proxy)' },
  { component: 'Green LED', pin: 'D3', role: 'Tier 1 Safe / Potable Alert' },
  { component: 'Yellow LED', pin: 'D4', role: 'Tiers 2–11 Non-Potable Caution' },
  { component: 'Red LED', pin: 'D5', role: 'UNUSABLE Hazard Alert' },
  { component: 'Piezo Buzzer', pin: 'D6', role: 'Acoustic Alarm on RED Hazard' },
  { component: 'Relay Module', pin: 'D7', role: 'Cutoff Valve / Pump Control' },
];
