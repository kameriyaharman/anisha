import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, Linking, Alert, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { api, upload, saveToken, inr, fdate, openDocument, openLeadDocument } from './api';
import { C, s, Btn, Field, Select, Check, Card, Header, Badge, Screen, Empty, Loading, ErrorText, Row, TabBar, Logo, Brand } from './ui';
import { openWebsite } from './pay';

const STATUSES = ['Request Received', 'Under Review', 'Documents Required', 'Partner Assigned', 'Processing', 'Completed', 'Rejected', 'Cancelled'];
const notify = (m) => (Platform.OS === 'web' ? window.alert(m) : Alert.alert('ANISHA ONE', m));
const StaffTag = () => <View style={{ backgroundColor: C.gold, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 }}><Text style={{ color: C.navy, fontWeight: '900', fontSize: 11 }}>STAFF</Text></View>;

export function StaffLogin({ nav, onLogin }) {
  const [login, setLogin] = useState(''); const [password, setPassword] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true); setErr('');
    try { const r = await api('/auth/staff/login', { method: 'POST', body: { login, password } }); await saveToken('staff', r.token); onLogin(r.user); } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="" onBack={nav.pop} />
      <Screen>
        <View style={{ alignItems: 'center', marginTop: 20 }}><Logo size={64} /><View style={{ height: 8 }} /><Brand /><Text style={s.muted}>All Financial & Business Services in One App</Text></View>
        <Text style={{ fontSize: 20, fontWeight: '900', textAlign: 'center', color: C.navy, marginTop: 26 }}>Staff Login</Text>
        <Text style={[s.muted, { textAlign: 'center' }]}>Account created by Admin</Text>
        <Field label="Staff ID / mobile" value={login} onChangeText={setLogin} autoCapitalize="characters" placeholder="STF-014" />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry placeholder="••••••" />
        <ErrorText text={err} />
        <Btn title="Login" onPress={go} loading={busy} style={{ marginTop: 18 }} />
        <Text style={[s.muted, { textAlign: 'center', marginTop: 10 }]}>Session auto-expires · login logged</Text>
      </Screen>
    </View>
  );
}

export function StaffMain({ nav, user, onLogout }) {
  const [tab, setTab] = useState('dash');
  const tabs = [['dash', '📊', 'Home'], ['assigned', '📂', 'Assigned'], ['leads', '📥', 'Leads'], ['follow', '⏰', 'Follow-up'], ['report', '📝', 'Report'], ['profile', '👤', 'Profile']];
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ flex: 1 }}>
        {tab === 'dash' && <Dash nav={nav} user={user} />}
        {tab === 'assigned' && <Assigned nav={nav} />}
        {tab === 'leads' && <Leads nav={nav} />}
        {tab === 'follow' && <Followups nav={nav} />}
        {tab === 'report' && <Report user={user} />}
        {tab === 'profile' && <StaffProfile nav={nav} onLogout={onLogout} />}
      </View>
      <TabBar tabs={tabs} cur={tab} onChange={setTab} />
    </View>
  );
}

function Dash({ nav, user }) {
  const [d, setD] = useState(null);
  useEffect(() => { api('/staff/dashboard').then(setD).catch((e) => notify(e.message)); }, []);
  const L = d && d.leads ? d.leads : null;
  const tiles = d ? [['Assigned leads', d.assigned, C.navy], ['New applications', d.new_apps, C.gold], ['Pending documents', d.pending_docs, C.red], ['Follow-up today', d.followups_today, C.blue], ['Completed cases', d.completed, C.green], ['This month', d.completed_month, C.green]] : [];
  return (
    <View style={{ flex: 1 }}>
      <Header title={`Dashboard · ${user.name}`} right={<StaffTag />} />
      {!d ? <Loading /> : (
        <Screen>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 }}>
            {tiles.map(([l, v, c]) => <View key={l} style={{ width: '50%', padding: 5 }}><View style={[s.card, { marginBottom: 0 }]}><Text style={s.muted}>{l}</Text><Text style={{ fontSize: 26, fontWeight: '900', color: c }}>{v}</Text></View></View>)}
          </View>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <TouchableOpacity onPress={() => openWebsite()} style={[s.card, { flex: 1, alignItems: 'center', marginBottom: 0 }]}><Text style={{ fontSize: 24 }}>🌐</Text><Text style={{ fontWeight: '800', color: C.navy, marginTop: 4 }}>Visit our website</Text></TouchableOpacity>
            <TouchableOpacity onPress={() => nav.push('PayInfo', { notify })} style={[s.card, { flex: 1, alignItems: 'center', marginBottom: 0 }]}><Text style={{ fontSize: 24 }}>💳</Text><Text style={{ fontWeight: '800', color: C.navy, marginTop: 4 }}>Payment QR / UPI</Text></TouchableOpacity>
          </View>
          {L ? (
            <Card style={{ marginTop: 12, borderColor: C.gold }} onPress={() => nav.push('ShareLead')}>
              <Text style={s.h2}>My shared leads</Text>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                {[['Shared', L.total, C.navy], ['Pending', L.pending, C.gold], ['Approved', L.approved, C.green], ['Incentive', inr(L.incentive_total), C.green]].map(([l, v, c]) => <View key={l} style={{ alignItems: 'center', flex: 1 }}><Text style={{ fontSize: 18, fontWeight: '900', color: c }}>{v}</Text><Text style={s.muted}>{l}</Text></View>)}
              </View>
              <Text style={{ color: C.navy, fontWeight: '800', marginTop: 10, textAlign: 'center' }}>+ Share a new lead</Text>
            </Card>
          ) : null}
          <Text style={[s.h2, { marginTop: 16 }]}>Today</Text>
          {d.today.map((f) => <Card key={f.id} onPress={() => f.application_id && nav.push('StaffApp', { id: f.application_id })}><Text style={{ fontWeight: '700' }}>{f.customer_name || 'Customer'} — {f.note}</Text><Text style={s.muted}>{fdate(f.due_at, true)}</Text></Card>)}
          {!d.today.length ? <Empty text="No follow-ups due today" /> : null}
        </Screen>
      )}
    </View>
  );
}

function Assigned({ nav }) {
  const [q, setQ] = useState(''); const [list, setList] = useState(null);
  const load = useCallback(() => api('/staff/applications?q=' + encodeURIComponent(q)).then(setList).catch(() => setList([])), [q]);
  useEffect(() => { load(); }, []);
  return (
    <View style={{ flex: 1 }}>
      <Header title="Assigned applications" right={<StaffTag />} />
      <Screen>
        <Field value={q} onChangeText={setQ} onSubmitEditing={load} placeholder="🔍 App ID / name" returnKeyType="search" style={{ marginTop: 0 }} />
        <View style={{ height: 10 }} />
        {!list ? <Loading /> : list.map((a) => (
          <Card key={a.id} onPress={() => nav.push('StaffApp', { id: a.id })}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ fontWeight: '800' }}>{a.app_no}</Text><Badge text={a.status} /></View>
            <Text style={s.muted}>{a.customer_name} · {a.service_name}{a.amount ? ' · ' + inr(a.amount) : ''}</Text>
          </Card>
        ))}
        {list && !list.length ? <Empty text="No applications assigned" /> : null}
        <Text style={[s.muted, { textAlign: 'center' }]}>You see only customers assigned to you</Text>
      </Screen>
    </View>
  );
}

export function StaffApp({ nav, params }) {
  const [a, setA] = useState(null);
  const [st, setSt] = useState(''); const [remark, setRemark] = useState(''); const [internal, setInternal] = useState(''); const [pending, setPending] = useState(''); const [notifyC, setNotifyC] = useState(true);
  const [busy, setBusy] = useState(false);
  const [showUp, setShowUp] = useState(false); const [upType, setUpType] = useState('Sanction letter'); const [upFinal, setUpFinal] = useState(true); const [upBusy, setUpBusy] = useState(false);
  const load = useCallback(() => api('/staff/applications/' + params.id).then((x) => { setA(x); setSt(x.status); setRemark(x.customer_remark || ''); setPending((x.pending_docs || []).join(', ')); }).catch((e) => notify(e.message)), [params.id]);
  useEffect(() => { load(); }, [load]);
  if (!a) return <View style={{ flex: 1 }}><Header title="" onBack={nav.pop} /><Loading /></View>;
  const contact = (ch, url) => { api(`/staff/applications/${a.id}/contact`, { method: 'POST', body: { channel: ch } }).catch(() => {}); Linking.openURL(url); };
  const verify = async (id, status) => { await api(`/staff/documents/${id}/verify`, { method: 'POST', body: { status, remark: status === 'Rejected' ? 'unclear — please upload a clear copy' : null } }); load(); };
  const save = async () => {
    setBusy(true);
    try { await api(`/staff/applications/${a.id}/status`, { method: 'POST', body: { status: st, remark, internal_note: internal, notify: notifyC, pending_docs: pending.split(',').map((x) => x.trim()).filter(Boolean) } }); notify('Update saved ✓'); setInternal(''); load(); } catch (e) { notify(e.message); }
    setBusy(false);
  };
  const staffUpload = async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
    if (r.canceled) return;
    setUpBusy(true);
    try { await upload(`/staff/applications/${a.id}/documents`, r.assets[0], { doc_type: upType, ...(upFinal ? { final: '1' } : {}) }); notify('Uploaded ✓' + (upFinal ? ' — customer can see it in My Documents' : '')); setShowUp(false); load(); } catch (e) { notify(e.message); }
    setUpBusy(false);
  };
  const docsReq = Array.from(new Set([...(a.service_documents || []), ...(a.pending_docs || [])]));
  return (
    <View style={{ flex: 1 }}>
      <Header title={`Customer · ${a.customer_name}`} onBack={nav.pop} right={<StaffTag />} />
      <Screen>
        <Card>
          <Row k="Customer ID" v={a.customer_code} /><Row k="Mobile" v={a.customer_mobile} /><Row k="District" v={a.customer_district || '—'} /><Row k="Language" v={(a.customer_language || '').toUpperCase()} />
          <Row k="Application" v={`${a.app_no.slice(-6)} · ${a.service_name}`} />{a.amount ? <Row k="Amount" v={inr(a.amount)} /> : null}
          {Object.entries(a.form_data || {}).filter(([, v]) => v !== '' && v != null).map(([k, v]) => <Row key={k} k={a.form_labels[k] || k} v={String(v === true ? 'Yes' : v)} />)}
          {a.partner_name ? <Row k="Partner" v={a.partner_name} /> : null}
        </Card>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Btn title="📞 Call" kind="navy" style={{ flex: 1 }} onPress={() => contact('call', `tel:${a.customer_mobile}`)} />
          <Btn title="💬 WhatsApp" kind="wa" style={{ flex: 1 }} onPress={() => contact('whatsapp', `https://wa.me/91${a.customer_mobile}`)} />
          <Btn title="✉ Email" kind="light" style={{ flex: 1 }} disabled={!a.customer_email} onPress={() => contact('email', `mailto:${a.customer_email}`)} />
        </View>
        <Text style={[s.muted, { textAlign: 'center', marginVertical: 6 }]}>call / WhatsApp logged</Text>

        <Text style={s.h2}>Document verification</Text>
        {docsReq.filter((d) => !a.documents.find((x) => x.doc_type === d)).map((d) => <Card key={d} style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ fontWeight: '700' }}>📄 {d}</Text><Badge text="Missing" /></Card>)}
        {a.documents.map((d) => (
          <Card key={d.id}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ fontWeight: '700', flex: 1 }}>📄 {d.doc_type}</Text><Badge text={d.status} /></View>
            <Text style={s.muted}>{d.original_name}{d.remark ? ' · ' + d.remark : ''}</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <Btn title="👁 View" kind="navy" small style={{ flex: 1 }} disabled={!d.has_file} onPress={() => openDocument(d.id).catch((e) => notify(e.message))} />
              <Btn title="✓ Verify" kind="green" small style={{ flex: 1 }} onPress={() => verify(d.id, 'Verified')} />
              <Btn title="✗ Reject" kind="red" small style={{ flex: 1 }} onPress={() => verify(d.id, 'Rejected')} />
            </View>
          </Card>
        ))}
        {!showUp ? <Btn title="⬆ Upload document (staff)" kind="light" onPress={() => setShowUp(true)} /> : (
          <Card style={{ borderColor: C.gold }}>
            <Text style={s.h2}>Upload document</Text>
            <Select label="Document type" value={upType} onChange={setUpType} options={['Sanction letter', 'Policy copy', 'Disbursement letter', 'Certificate', 'Acknowledgement', 'Agreement', 'Other']} />
            <Check value={upFinal} onChange={setUpFinal} label="Final document for customer (customer can see & download it)" />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              <Btn title="Cancel" kind="light" style={{ flex: 1 }} onPress={() => setShowUp(false)} />
              <Btn title="Choose file & upload" style={{ flex: 2 }} loading={upBusy} onPress={staffUpload} />
            </View>
          </Card>
        )}

        <Card style={{ marginTop: 14 }}>
          <Text style={s.h2}>Update application</Text>
          <Select label="Change status" value={st} onChange={setSt} options={STATUSES} />
          <Field label="Remark (visible to customer)" value={remark} onChangeText={setRemark} multiline />
          <Field label="Pending documents (comma separated)" value={pending} onChangeText={setPending} />
          <Field label="Internal note" value={internal} onChangeText={setInternal} multiline />
          <Check value={notifyC} onChange={setNotifyC} label="Notify customer (push + SMS)" />
          <Btn title="Save update" onPress={save} loading={busy} style={{ marginTop: 14 }} />
        </Card>
        <Btn title="⏰ Add follow-up" kind="ghost" onPress={() => nav.push('AddFollowup', { a })} />
        <Text style={[s.h2, { marginTop: 16 }]}>History</Text>
        {a.history.map((h, i) => <Text key={i} style={{ marginBottom: 6, fontSize: 13 }}><Text style={{ fontWeight: '800' }}>{fdate(h.created_at, true)}</Text> · {h.status}{h.remark ? ' — ' + h.remark : ''}{h.internal_note ? `\n   🔒 ${h.internal_note}` : ''}</Text>)}
      </Screen>
    </View>
  );
}

export function AddFollowup({ nav, params }) {
  const t = new Date(Date.now() + 3600e3);
  const [date, setDate] = useState(t.toISOString().slice(0, 10)); const [time, setTime] = useState(String(t.getHours()).padStart(2, '0') + ':00');
  const [note, setNote] = useState(''); const [kind, setKind] = useState('call');
  const save = async () => { try { await api('/staff/followups', { method: 'POST', body: { application_id: params.a.id, note, kind, due_at: `${date}T${time}:00` } }); notify('Reminder set ✓'); nav.pop(); } catch (e) { notify(e.message); } };
  return (
    <View style={{ flex: 1 }}><Header title="Add follow-up" onBack={nav.pop} />
      <Screen>
        <Text style={s.muted}>{params.a.customer_name} · {params.a.app_no}</Text>
        <Select label="Type" value={kind} onChange={setKind} options={[['call', '📞 Call'], ['document', '📄 Document'], ['lender', '🏦 Lender'], ['visit', '📍 Visit']]} />
        <Field label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} /><Field label="Time (HH:MM)" value={time} onChangeText={setTime} />
        <Field label="Note" value={note} onChangeText={setNote} placeholder="Call after review" />
        <Btn title="+ Set reminder" onPress={save} style={{ marginTop: 16 }} />
      </Screen>
    </View>
  );
}

const LEAD_BADGE = { Pending: 'Requested', Approved: 'Verified', Converted: 'Completed', Rejected: 'Rejected' };
function Leads({ nav }) {
  const [d, setD] = useState(null);
  const [months, setMonths] = useState([]); const [showAll, setShowAll] = useState(false);
  const load = useCallback(() => { api('/staff/leads').then(setD).catch(() => setD({ leads: [], summary: {} })); api('/staff/leads/monthly').then(setMonths).catch(() => {}); }, []);
  useEffect(() => { load(); }, [load]);
  const sm = d ? d.summary : {};
  const mname = (x) => { const [y, mo] = x.split('-'); return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+mo - 1] + ' ' + y; };
  return (
    <View style={{ flex: 1 }}>
      <Header title="My leads" right={<StaffTag />} />
      {!d ? <Loading /> : <Screen>
        <Btn title="+ Share Lead" onPress={() => nav.push('ShareLead', { onDone: load })} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5, marginTop: 10 }}>
          {[['Pending', sm.pending, C.gold], ['Approved', sm.approved, C.green], ['Rejected', sm.rejected, C.red], ['Incentive earned', inr(sm.incentive_total), C.green], ['Incentive paid', inr(sm.incentive_paid), C.blue], ['Incentive due', inr(sm.incentive_due), C.navy]].map(([l, v, c]) => (
            <View key={l} style={{ width: '33.33%', padding: 5 }}><View style={[s.card, { marginBottom: 0, padding: 10 }]}><Text style={[s.muted, { fontSize: 11.5 }]}>{l}</Text><Text style={{ fontSize: 17, fontWeight: '900', color: c }}>{v == null ? 0 : v}</Text></View></View>
          ))}
        </View>
        <Text style={[s.h2, { marginTop: 14 }]}>Month-wise leads & incentive</Text>
        <Card style={{ padding: 0 }}>
          <View style={{ flexDirection: 'row', padding: 10, borderBottomWidth: 1, borderColor: C.line, backgroundColor: '#f4f6fb' }}>
            {['Month', 'Shared', 'Approved', 'Incentive', 'Paid'].map((h, i) => <Text key={h} style={{ flex: i === 0 ? 1.3 : 1, fontSize: 11.5, fontWeight: '800', color: C.muted, textAlign: i ? 'right' : 'left' }}>{h}</Text>)}
          </View>
          {(showAll ? months : months.slice(0, 3)).map((m) => (
            <View key={m.month} style={{ flexDirection: 'row', padding: 10, borderBottomWidth: 1, borderColor: C.line }}>
              <Text style={{ flex: 1.3, fontWeight: '800' }}>{mname(m.month)}</Text>
              <Text style={{ flex: 1, textAlign: 'right' }}>{m.shared}</Text>
              <Text style={{ flex: 1, textAlign: 'right', color: C.green, fontWeight: '700' }}>{m.approved}</Text>
              <Text style={{ flex: 1, textAlign: 'right', fontWeight: '700' }}>{inr(m.incentive_earned)}</Text>
              <Text style={{ flex: 1, textAlign: 'right', color: C.blue }}>{inr(m.incentive_paid)}</Text>
            </View>
          ))}
          {!months.length ? <Text style={[s.muted, { padding: 12 }]}>No leads yet.</Text> : null}
          {months.length > 3 ? <TouchableOpacity onPress={() => setShowAll(!showAll)}><Text style={{ textAlign: 'center', padding: 10, color: C.gold, fontWeight: '800' }}>{showAll ? 'Show less' : `Show all ${months.length} months`}</Text></TouchableOpacity> : null}
        </Card>
        <Text style={[s.h2, { marginTop: 14 }]}>Lead tracking</Text>
        {d.leads.map((l) => (
          <Card key={l.id}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontWeight: '800' }}>{l.lead_no} · {l.customer_name}</Text>
              <Badge text={LEAD_BADGE[l.status] || l.status} label={l.status === 'Approved' ? 'Approved ✓' : l.status} />
            </View>
            <Text style={s.muted}>{l.mobile}{l.service_name ? ' · ' + l.service_name : ''}{l.amount ? ' · ' + inr(l.amount) : ''} · {fdate(l.created_at)}</Text>
            {['Approved', 'Converted'].includes(l.status) ? (
              <View style={{ backgroundColor: '#e3f6ea', borderRadius: 8, padding: 8, marginTop: 8 }}>
                <Text style={{ color: '#16803c', fontWeight: '800' }}>Approved by admin{l.approved_at ? ' · ' + fdate(l.approved_at) : ''}</Text>
                <Text style={{ color: '#16803c' }}>Incentive: {Number(l.incentive) ? inr(l.incentive) + ' · ' + (l.incentive_status === 'Paid' ? 'Paid ✓' : 'Payment pending') : 'to be decided'}</Text>
                {l.app_no ? <Text style={{ color: '#16803c' }}>Application: {l.app_no} ({l.application_status})</Text> : null}
              </View>
            ) : null}
            {l.status === 'Pending' ? <Text style={[s.muted, { marginTop: 6 }]}>⏳ Waiting for admin approval</Text> : null}
            <TouchableOpacity onPress={() => nav.push('LeadDocs', { lead: l, onDone: load })} style={{ marginTop: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderColor: C.line, paddingTop: 8 }}>
              <Text style={{ color: C.navy, fontWeight: '700' }}>📎 Documents ({Number(l.doc_count) || 0})</Text>
              <Text style={{ color: C.gold, fontWeight: '800' }}>View / Upload ›</Text>
            </TouchableOpacity>
            {l.admin_remark ? <Text style={{ marginTop: 6, fontSize: 13 }}>Admin: {l.admin_remark}</Text> : null}
          </Card>
        ))}
        {!d.leads.length ? <Empty text="No leads shared yet. Tap “Share Lead” to send a customer to the office." /> : null}
      </Screen>}
    </View>
  );
}

const LEAD_DOC_TYPES = ['Aadhaar card', 'PAN card', 'Photo', 'Bank statement', 'Salary slip', 'ITR', 'Address proof', 'Property papers', 'Old policy', 'Other'];
const parseList = (v) => { if (Array.isArray(v)) return v; try { const x = JSON.parse(v || '[]'); return Array.isArray(x) ? x : []; } catch (e) { return []; } };
async function pickLeadFile(source) {
  if (source === 'camera') {
    const p = await ImagePicker.requestCameraPermissionsAsync();
    if (!p.granted && Platform.OS !== 'web') { notify('Camera permission is needed to take a photo'); return null; }
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.6 });
    return r.canceled ? null : r.assets[0];
  }
  if (source === 'gallery') {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 });
    return r.canceled ? null : r.assets[0];
  }
  const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
  return r.canceled ? null : r.assets[0];
}
// choose a document type, then camera / gallery / PDF
function AddLeadDoc({ types, onPicked, busy }) {
  const [type, setType] = useState(types[0]); const [other, setOther] = useState('');
  const go = async (src) => {
    const a = await pickLeadFile(src);
    if (!a) return;
    if (a.fileSize && a.fileSize > 10 * 1024 * 1024) return notify('File too large (max 10 MB)');
    onPicked(type === 'Other' ? (other.trim() || 'Other document') : type, a);
  };
  return (
    <Card style={{ borderColor: C.gold }}>
      <Select label="Document type" value={type} onChange={setType} options={types} />
      {type === 'Other' ? <Field label="Document name" value={other} onChangeText={setOther} placeholder="e.g. Rent agreement" /> : null}
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
        {[['camera', '📷 Camera'], ['gallery', '🖼 Gallery'], ['pdf', '📄 PDF']].map(([k, l]) => <Btn key={k} title={l} kind="ghost" small style={{ flex: 1 }} loading={busy && k === 'pdf'} onPress={() => go(k)} />)}
      </View>
    </Card>
  );
}

export function LeadDocs({ nav, params }) {
  const { lead } = params;
  const [docs, setDocs] = useState(null); const [busy, setBusy] = useState(false);
  const load = useCallback(() => api(`/staff/leads/${lead.id}/documents`).then(setDocs).catch((e) => { setDocs([]); notify(e.message); }), [lead.id]);
  useEffect(() => { load(); }, [load]);
  const add = async (type, asset) => {
    setBusy(true);
    try { await upload(`/staff/leads/${lead.id}/documents`, asset, { doc_type: type }); notify('Uploaded ✓'); load(); if (params.onDone) params.onDone(); } catch (e) { notify(e.message); }
    setBusy(false);
  };
  const del = async (d) => {
    const go = async () => { try { await api(`/staff/lead-documents/${d.id}/delete`, { method: 'POST' }); load(); if (params.onDone) params.onDone(); } catch (e) { notify(e.message); } };
    if (Platform.OS === 'web') { if (window.confirm('Remove this document?')) go(); } else Alert.alert('Remove document?', d.doc_type, [{ text: 'Cancel' }, { text: 'Remove', style: 'destructive', onPress: go }]);
  };
  return (
    <View style={{ flex: 1 }}><Header title={`${lead.lead_no} · Documents`} onBack={nav.pop} right={<StaffTag />} />
      {!docs ? <Loading /> : <Screen>
        <Text style={s.muted}>{lead.customer_name} · {lead.mobile}{lead.service_name ? ' · ' + lead.service_name : ''}</Text>
        {docs.map((d) => (
          <Card key={d.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={{ fontSize: 20 }}>📄</Text>
            <View style={{ flex: 1 }}><Text style={{ fontWeight: '800' }}>{d.doc_type}</Text><Text style={s.muted} numberOfLines={1}>{d.original_name} · {fdate(d.created_at)}</Text></View>
            <Btn title="👁 View" small kind="light" onPress={() => openLeadDocument(d.id).catch((e) => notify(e.message))} />
            {lead.status === 'Pending' ? <TouchableOpacity onPress={() => del(d)}><Text style={{ color: C.red, fontWeight: '700' }}>✕</Text></TouchableOpacity> : null}
          </Card>
        ))}
        {!docs.length ? <Empty text="No documents yet. Add the customer's documents below." /> : null}
        <Text style={[s.h2, { marginTop: 14 }]}>Add document</Text>
        <AddLeadDoc types={LEAD_DOC_TYPES} busy={busy} onPicked={add} />
        {busy ? <Text style={[s.muted, { textAlign: 'center' }]}>Uploading…</Text> : null}
      </Screen>}
    </View>
  );
}

export function ShareLead({ nav, params = {} }) {
  const [f, setF] = useState({ customer_name: '', mobile: '', city: '', service_id: '', amount: '', notes: '' });
  const [svcs, setSvcs] = useState([]); const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const [docs, setDocs] = useState([]); const [adding, setAdding] = useState(false);
  useEffect(() => { api('/staff/services-list').then(setSvcs).catch(() => {}); }, []);
  const set = (k) => (v) => setF({ ...f, [k]: v });
  const sel = svcs.find((x) => String(x.id) === String(f.service_id));
  const hits = q.length > 1 ? svcs.filter((x) => x.name_en.toLowerCase().includes(q.toLowerCase())).slice(0, 6) : [];
  const save = async () => {
    setBusy(true); setErr('');
    try {
      const r = await api('/staff/leads', { method: 'POST', body: f });
      let failed = 0;
      for (const d of docs) { try { await upload(`/staff/leads/${r.id}/documents`, d.asset, { doc_type: d.doc_type }); } catch (e) { failed += 1; } }
      notify(`Lead ${r.lead_no} shared ✓${docs.length ? ` with ${docs.length - failed} document(s)` : ''} — admin will review it${failed ? `\n${failed} document(s) failed — open the lead in “My leads” to upload again.` : ''}`);
      if (params.onDone) params.onDone(); nav.pop();
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <View style={{ flex: 1 }}><Header title="Share Lead" onBack={nav.pop} right={<StaffTag />} />
      <Screen>
        <Text style={s.muted}>Share your customer's lead with the office. Admin will approve it and your incentive will show in “My leads”.</Text>
        <Field label="Customer name" req value={f.customer_name} onChangeText={set('customer_name')} />
        <Field label="Customer mobile" req value={f.mobile} onChangeText={set('mobile')} keyboardType="phone-pad" maxLength={14} />
        <Field label="City / District" value={f.city} onChangeText={set('city')} />
        <Field label="Service" value={sel ? sel.name_en : q} onChangeText={(v) => { setQ(v); setF({ ...f, service_id: '' }); }} placeholder="Type to search e.g. Home Loan" />
        {!sel && hits.map((h) => <TouchableOpacity key={h.id} onPress={() => { setF({ ...f, service_id: h.id }); setQ(''); }} style={{ paddingVertical: 9, borderBottomWidth: 1, borderColor: C.line }}><Text style={{ fontWeight: '700', color: C.navy }}>{h.name_en} <Text style={s.muted}>· {h.category}</Text></Text></TouchableOpacity>)}
        <Field label="Amount (loan / premium, if any)" value={f.amount} onChangeText={set('amount')} keyboardType="numeric" placeholder="₹" />
        <Field label="Notes" value={f.notes} onChangeText={set('notes')} multiline placeholder="Customer requirement, best time to call…" />
        <Text style={[s.h2, { marginTop: 18 }]}>Documents (optional)</Text>
        {sel && parseList(sel.documents).length ? <Text style={s.muted}>Needed for {sel.name_en}: {parseList(sel.documents).join(', ')}</Text> : <Text style={s.muted}>Add customer's Aadhaar, PAN, bank statement etc. You can also add them later from “My leads”.</Text>}
        {docs.map((d, i) => (
          <Card key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 }}>
            <Text style={{ fontSize: 20 }}>✅</Text>
            <View style={{ flex: 1 }}><Text style={{ fontWeight: '800' }}>{d.doc_type}</Text><Text style={s.muted} numberOfLines={1}>{d.asset.fileName || d.asset.name || 'photo'}</Text></View>
            <TouchableOpacity onPress={() => setDocs(docs.filter((_, j) => j !== i))}><Text style={{ color: C.red, fontWeight: '700' }}>Remove</Text></TouchableOpacity>
          </Card>
        ))}
        {adding ? <AddLeadDoc types={[...new Set([...(sel ? parseList(sel.documents) : []), ...LEAD_DOC_TYPES])]} onPicked={(t, a) => { setDocs([...docs, { doc_type: t, asset: a }]); setAdding(false); }} />
          : <Btn title="📎 Add document" kind="light" onPress={() => setAdding(true)} style={{ marginTop: 8 }} />}
        <ErrorText text={err} />
        <Btn title={docs.length ? `Share Lead with ${docs.length} document(s)` : 'Share Lead'} onPress={save} loading={busy} style={{ marginTop: 16 }} />
      </Screen>
    </View>
  );
}

function Followups({ nav }) {
  const [list, setList] = useState(null);
  const load = () => api('/staff/followups').then(setList).catch(() => setList([]));
  useEffect(() => { load(); }, []);
  const ic = { call: '📞', document: '📄', lender: '🏦', visit: '📍' };
  return (
    <View style={{ flex: 1 }}>
      <Header title="Follow-up reminders" right={<StaffTag />} />
      {!list ? <Loading /> : <Screen>
        {list.map((f) => (
          <Card key={f.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={{ fontWeight: '900', color: C.navy, width: 66 }}>{fdate(f.due_at, true).split(', ')[1]}{'\n'}<Text style={[s.muted, { fontSize: 11 }]}>{fdate(f.due_at).slice(0, 6)}</Text></Text>
            <TouchableOpacity style={{ flex: 1 }} onPress={() => f.application_id && nav.push('StaffApp', { id: f.application_id })}><Text style={{ fontWeight: '800' }}>{f.customer_name || '—'}</Text><Text style={s.muted}>{f.note}</Text></TouchableOpacity>
            <Text style={{ fontSize: 18 }}>{ic[f.kind] || '⏰'}</Text>
            <Btn title="Done" small kind="light" onPress={async () => { await api(`/staff/followups/${f.id}/done`, { method: 'POST' }); load(); }} />
          </Card>
        ))}
        {!list.length ? <Empty text="No pending follow-ups. Add one from an application." /> : null}
      </Screen>}
    </View>
  );
}

function Report({ user }) {
  const [r, setR] = useState(null);
  const [f, setF] = useState({ calls: '0', docs_verified: '0', status_updates: '0', completed: '0', summary: '', issues: '' });
  useEffect(() => {
    api('/staff/report/today').then((x) => {
      setR(x); const src = x.saved || x.auto;
      setF({ calls: String(src.calls || 0), docs_verified: String(src.docs_verified || 0), status_updates: String(src.status_updates || 0), completed: String(src.completed || 0), summary: (x.saved && x.saved.summary) || '', issues: (x.saved && x.saved.issues) || '' });
    }).catch(() => setR({}));
  }, []);
  const set = (k) => (v) => setF({ ...f, [k]: v });
  if (!r) return <Loading />;
  return (
    <View style={{ flex: 1 }}>
      <Header title="Daily work report" right={<StaffTag />} />
      <Screen>
        <Text style={s.muted}>{fdate(new Date())} · {user.name} {r.saved ? '· submitted ✓' : ''}</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[['calls', 'Calls made'], ['docs_verified', 'Docs verified']].map(([k, l]) => <Field key={k} style={{ flex: 1 }} label={l} value={f[k]} onChangeText={set(k)} keyboardType="number-pad" />)}
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[['status_updates', 'Status updates'], ['completed', 'Completed']].map(([k, l]) => <Field key={k} style={{ flex: 1 }} label={l} value={f[k]} onChangeText={set(k)} keyboardType="number-pad" />)}
        </View>
        <Field label="Work summary" value={f.summary} onChangeText={set('summary')} multiline />
        <Field label="Issues" value={f.issues} onChangeText={set('issues')} multiline />
        <Btn title="Submit report" style={{ marginTop: 16 }} onPress={async () => { try { await api('/staff/report', { method: 'POST', body: f }); notify('Report submitted ✓'); } catch (e) { notify(e.message); } }} />
      </Screen>
    </View>
  );
}

function StaffProfile({ nav, onLogout }) {
  const [me, setMe] = useState(null);
  useEffect(() => { api('/staff/me').then(setMe).catch(() => {}); }, []);
  return (
    <View style={{ flex: 1 }}>
      <Header title="Profile" right={<StaffTag />} />
      {!me ? <Loading /> : <Screen>
        <Card><Row k="Staff ID" v={me.code} /><Row k="Name" v={me.name} /><Row k="Mobile" v={me.mobile} /><Row k="Role" v={me.role === 'teamlead' ? 'Team lead' : 'Staff'} /><Row k="Department" v={me.department || '—'} /><Row k="Services" v={me.services_handled || '—'} /></Card>
        <Btn title="🔑 Change password" kind="light" onPress={() => nav.push('ChangePassword', { staff: true })} style={{ marginBottom: 10 }} />
        <Btn title="🚪 Logout" kind="red" onPress={onLogout} />
      </Screen>}
    </View>
  );
}
