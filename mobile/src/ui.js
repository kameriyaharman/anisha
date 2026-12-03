import React from 'react';
import { View, Text, TouchableOpacity, TextInput, StyleSheet, ActivityIndicator, ScrollView, Platform } from 'react-native';

export const C = { navy: '#1B2160', navy2: '#252D7A', gold: '#C9A227', gold2: '#E2BD45', ink: '#1C2340', muted: '#6A7090', line: '#E4E7F0', bg: '#F3F5FA', green: '#1AA34A', red: '#D93030', white: '#fff', blue: '#2840A8', yellow: '#FFF3CC' };

export function Logo({ size = 56, light }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ width: size, height: size, borderRadius: size * 0.22, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: C.navy, fontSize: size * 0.6, fontWeight: '900' }}>1</Text>
      </View>
    </View>
  );
}

export function Brand({ light, small }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <Text style={{ fontSize: small ? 18 : 26, fontWeight: '900', color: light ? '#fff' : C.navy, letterSpacing: 1 }}>ANISHA <Text style={{ color: C.gold }}>ONE</Text></Text>
    </View>
  );
}

export function Btn({ title, onPress, kind = 'gold', disabled, style, small, loading }) {
  const bg = { gold: C.gold, navy: C.navy, red: C.red, green: C.green, light: '#EEF0F7', ghost: '#fff', wa: '#25D366' }[kind];
  const fg = ['light', 'ghost'].includes(kind) ? C.navy : '#fff';
  return (
    <TouchableOpacity onPress={onPress} disabled={disabled || loading} activeOpacity={0.8}
      style={[{ backgroundColor: bg, borderRadius: 10, paddingVertical: small ? 8 : 13, paddingHorizontal: small ? 12 : 16, alignItems: 'center', opacity: disabled ? 0.5 : 1, borderWidth: kind === 'ghost' ? 1.5 : 0, borderColor: C.navy }, style]}>
      {loading ? <ActivityIndicator color={fg} /> : <Text style={{ color: fg, fontWeight: '800', fontSize: small ? 13 : 15 }}>{title}</Text>}
    </TouchableOpacity>
  );
}

export function Field({ label, req, style, ...p }) {
  return (
    <View style={[{ marginTop: 12 }, style]}>
      {label ? <Text style={s.label}>{label}{req ? ' *' : ''}</Text> : null}
      <TextInput placeholderTextColor="#9aa0b8" style={[s.input, p.multiline && { minHeight: 70, textAlignVertical: 'top' }]} {...p} />
    </View>
  );
}

export function Select({ label, value, options, onChange, req }) {
  return (
    <View style={{ marginTop: 12 }}>
      {label ? <Text style={s.label}>{label}{req ? ' *' : ''}</Text> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {options.map((o) => {
          const v = Array.isArray(o) ? o[0] : o; const l = Array.isArray(o) ? o[1] : o;
          const on = String(v) === String(value);
          return (
            <TouchableOpacity key={String(v)} onPress={() => onChange(v)} style={[s.pill, on && { backgroundColor: C.navy, borderColor: C.navy }]}>
              <Text style={{ color: on ? '#fff' : C.navy, fontWeight: '700', fontSize: 13 }}>{l}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

export function Check({ value, onChange, label }) {
  return (
    <TouchableOpacity onPress={() => onChange(!value)} style={{ flexDirection: 'row', alignItems: 'flex-start', marginTop: 12, gap: 10 }}>
      <View style={{ width: 22, height: 22, borderRadius: 5, borderWidth: 2, borderColor: value ? C.green : '#c3c8da', backgroundColor: value ? C.green : '#fff', alignItems: 'center', justifyContent: 'center' }}>
        {value ? <Text style={{ color: '#fff', fontWeight: '900', fontSize: 13 }}>✓</Text> : null}
      </View>
      <Text style={{ flex: 1, color: C.ink, fontSize: 13.5 }}>{label}</Text>
    </TouchableOpacity>
  );
}

export function Card({ children, style, onPress }) {
  const W = onPress ? TouchableOpacity : View;
  return <W onPress={onPress} activeOpacity={0.85} style={[s.card, style]}>{children}</W>;
}

export function Header({ title, onBack, right, dark }) {
  return (
    <View style={[s.header, dark && { backgroundColor: C.navy }]}>
      {onBack ? <TouchableOpacity onPress={onBack} style={{ padding: 6 }}><Text style={{ fontSize: 22, color: dark ? '#fff' : C.navy }}>←</Text></TouchableOpacity> : <View style={{ width: 8 }} />}
      <Text numberOfLines={1} style={{ flex: 1, fontSize: 17, fontWeight: '800', color: dark ? '#fff' : C.navy, marginLeft: 6 }}>{title}</Text>
      {right || null}
    </View>
  );
}

const STATUS_COLORS = {
  'Request Received': ['#efe5fb', '#6a2bb0'], 'Under Review': ['#e5ecff', '#2840a8'], 'Documents Required': ['#fff3cc', '#8a6400'], 'Partner Assigned': ['#e5ecff', '#2840a8'],
  Processing: ['#ffeedd', '#b05a00'], Completed: ['#e3f6ea', '#16803c'], Rejected: ['#fde4e4', '#b42323'], Cancelled: ['#fde4e4', '#b42323'],
  Verified: ['#e3f6ea', '#16803c'], Final: ['#e5ecff', '#2840a8'], Uploaded: ['#eceef4', '#555c78'], Missing: ['#fde4e4', '#b42323'], Paid: ['#e3f6ea', '#16803c'], Unpaid: ['#fde4e4', '#b42323'], New: ['#efe5fb', '#6a2bb0'],
};
export function Badge({ text, label }) {
  const [bg, fg] = STATUS_COLORS[text] || ['#eceef4', '#555c78'];
  return <View style={{ backgroundColor: bg, borderRadius: 12, paddingHorizontal: 9, paddingVertical: 3, alignSelf: 'flex-start' }}><Text style={{ color: fg, fontSize: 11.5, fontWeight: '800' }}>{label || text}</Text></View>;
}

export function Screen({ children, scroll = true, pad = true, style }) {
  if (!scroll) return <View style={[{ flex: 1, backgroundColor: C.bg }, pad && { padding: 16 }, style]}>{children}</View>;
  return <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={[pad && { padding: 16, paddingBottom: 40 }, style]} keyboardShouldPersistTaps="handled">{children}</ScrollView>;
}

export function Empty({ text }) { return <Text style={{ textAlign: 'center', color: C.muted, padding: 24 }}>{text}</Text>; }
export function Loading() { return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 }}><ActivityIndicator color={C.navy} size="large" /></View>; }
export function ErrorText({ text }) { return text ? <Text style={{ color: C.red, marginTop: 10, fontWeight: '600' }}>{text}</Text> : null; }

export function Row({ k, v, bold }) {
  return <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 7, borderBottomWidth: 1, borderColor: '#eef0f6' }}><Text style={{ color: C.muted, flex: 1 }}>{k}</Text><Text style={{ color: C.ink, fontWeight: bold ? '900' : '700', flex: 1.3, textAlign: 'right' }}>{v}</Text></View>;
}

export function TabBar({ tabs, cur, onChange }) {
  return (
    <View style={s.tabbar}>
      {tabs.map(([k, icon, label]) => (
        <TouchableOpacity key={k} onPress={() => onChange(k)} style={{ flex: 1, alignItems: 'center', paddingVertical: 6 }}>
          <Text style={{ fontSize: 19, opacity: cur === k ? 1 : 0.55 }}>{icon}</Text>
          <Text style={{ fontSize: 11, fontWeight: '700', color: cur === k ? C.navy : C.muted, marginTop: 1 }}>{label}</Text>
          {cur === k ? <View style={{ width: 22, height: 3, borderRadius: 2, backgroundColor: C.gold, marginTop: 3 }} /> : null}
        </TouchableOpacity>
      ))}
    </View>
  );
}

export const s = StyleSheet.create({
  label: { fontSize: 12.5, fontWeight: '700', color: '#3a4062', marginBottom: 5 },
  input: { borderWidth: 1.5, borderColor: '#d6dbea', borderRadius: 10, paddingHorizontal: 12, paddingVertical: Platform.OS === 'ios' ? 12 : 9, fontSize: 15, color: C.ink, backgroundColor: '#fff' },
  pill: { borderWidth: 1.5, borderColor: '#d6dbea', borderRadius: 18, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: '#fff' },
  card: { backgroundColor: '#fff', borderRadius: 14, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: C.line },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 10, backgroundColor: '#fff', borderBottomWidth: 1, borderColor: C.line },
  tabbar: { flexDirection: 'row', backgroundColor: '#fff', borderTopWidth: 1, borderColor: C.line, paddingBottom: Platform.OS === 'ios' ? 18 : 4 },
  h2: { fontSize: 17, fontWeight: '800', color: C.navy, marginBottom: 8 },
  muted: { color: C.muted, fontSize: 13 },
});
