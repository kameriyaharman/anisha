import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, Image, Linking, Alert, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { api, upload, saveToken, inr, fdate, BASE, openDocument } from './api';
import { C, s, Btn, Field, Select, Check, Card, Header, Badge, Screen, Empty, Loading, ErrorText, Row, TabBar, Logo, Brand } from './ui';
import { useT } from './i18n';
import { PayBox, usePayInfo } from './pay';

const PHONE = '8908090002';
const WA = '918908090002';
const ICON = { loans: '💰', insurance: '🛡', tax: '🧾', gst: '📑', business: '🏭', banking: '🏦', accounting: '🧮', property: '🏠', documentation: '📄', investment: '📈', consultancy: '💼' };
const FLOW = ['Request Received', 'Under Review', 'Documents Required', 'Partner Assigned', 'Processing', 'Completed'];
const notify = (msg) => (Platform.OS === 'web' ? window.alert(msg) : Alert.alert('ANISHA ONE', msg));

// ---------------------------------------------------------------- onboarding
export function Splash() {
  const { t } = useT();
  return (
    <View style={{ flex: 1, backgroundColor: C.navy, alignItems: 'center', justifyContent: 'center' }}>
      <Logo size={96} />
      <View style={{ height: 18 }} />
      <Brand light />
      <Text style={{ color: '#c9cdea', marginTop: 6 }}>{t('app.tagline')}</Text>
      <Text style={{ color: '#8f95c4', position: 'absolute', bottom: 40, fontSize: 12 }}>by Anisha Financial Services</Text>
    </View>
  );
}

export function Language({ nav, params = {} }) {
  const { lang, setLang, t } = useT();
  const L = [['hi', 'हिंदी', 'Hindi'], ['en', 'English', 'English'], ['or', 'ଓଡ଼ିଆ', 'Odia']];
  return (
    <Screen>
      <View style={{ alignItems: 'center', marginTop: 30 }}><Logo size={60} /><View style={{ height: 8 }} /><Brand /><Text style={s.muted}>{t('app.tagline')}</Text></View>
      <Text style={{ fontSize: 20, fontWeight: '800', color: C.navy, textAlign: 'center', marginTop: 30 }}>Choose your language</Text>
      <Text style={[s.muted, { textAlign: 'center', marginBottom: 20 }]}>भाषा चुनें · ଭାଷା ବାଛନ୍ତୁ</Text>
      {L.map(([k, n, e]) => (
        <TouchableOpacity key={k} onPress={() => setLang(k)} style={[s.card, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 18 }, lang === k && { borderColor: C.gold, borderWidth: 2, backgroundColor: '#fffbea' }]}>
          <Text style={{ fontSize: 20, fontWeight: '800', color: C.ink }}>{n}</Text><Text style={s.muted}>{e}</Text>
        </TouchableOpacity>
      ))}
      <Text style={[s.muted, { textAlign: 'center', marginVertical: 10 }]}>Change later from Profile → Settings</Text>
      <Btn title={t('btn.continue')} onPress={async () => { await AsyncStorage.setItem('lang_set', '1'); params.fromProfile ? nav.pop() : nav.replace('Onboarding'); }} />
    </Screen>
  );
}

export function Onboarding({ nav }) {
  const { t } = useT();
  const [i, setI] = useState(0);
  const [slides, setSlides] = useState([
    { title: 'Loans & Finance', body: 'Personal, business, home and vehicle loans from 30+ partner banks & NBFCs.', icons: ['💰', '🏦', '🚗'] },
    { title: 'Insurance, Taxation & Business Services', body: 'Motor, health & life insurance, ITR, GST and business registration — apply from your phone.', icons: ['🛡', '🧾', '🏭'] },
    { title: 'Property, Documents & Consultancy', body: 'Property help, agreements, document verification and expert consultation.', icons: ['🏠', '📄', '💼'] },
  ]);
  useEffect(() => { api('/content').then((c) => { if (Array.isArray(c.onboarding)) setSlides((old) => c.onboarding.map((x, k) => ({ ...old[k], ...x, icons: (old[k] || old[0]).icons }))); }).catch(() => {}); }, []);
  const sl = slides[i];
  return (
    <View style={{ flex: 1, backgroundColor: '#fff', padding: 24, paddingTop: 50 }}>
      <TouchableOpacity onPress={() => nav.replace('Auth')} style={{ alignSelf: 'flex-end' }}><Text style={{ color: C.muted, fontWeight: '700' }}>Skip</Text></TouchableOpacity>
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', gap: 14, marginBottom: 30 }}>{sl.icons.map((x) => <View key={x} style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line }}><Text style={{ fontSize: 34 }}>{x}</Text></View>)}</View>
        <Text style={{ fontSize: 22, fontWeight: '900', color: C.ink, textAlign: 'center' }}>{sl.title}</Text>
        <Text style={{ color: C.muted, textAlign: 'center', marginTop: 10, fontSize: 15, lineHeight: 22 }}>{sl.body}</Text>
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 24 }}>{slides.map((_, k) => <View key={k} style={{ width: k === i ? 22 : 8, height: 8, borderRadius: 4, backgroundColor: k === i ? C.gold : '#d6dbea' }} />)}</View>
      </View>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Btn title={t('btn.login')} kind="ghost" style={{ flex: 1 }} onPress={() => nav.replace('Auth')} />
        <Btn title={i < slides.length - 1 ? t('btn.continue') : t('btn.get_started')} style={{ flex: 1 }} onPress={() => (i < slides.length - 1 ? setI(i + 1) : nav.replace('Auth'))} />
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- auth
export function Auth({ nav, onLogin }) {
  const { lang } = useT();
  const [mode, setMode] = useState('login');
  const [mobile, setMobile] = useState(''); const [password, setPassword] = useState('');
  const [name, setName] = useState(''); const [email, setEmail] = useState(''); const [city, setCity] = useState('');
  const [agree, setAgree] = useState(false);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const reg = mode === 'reg';
  const go = async () => {
    setErr(''); setBusy(true);
    try {
      const body = { mobile, password };
      if (reg) { const c = city.split(','); Object.assign(body, { name, email, city: c[0].trim(), district: (c[1] || c[0]).trim(), consent: agree, language: lang }); }
      const r = await api(reg ? '/auth/register' : '/auth/login', { method: 'POST', body });
      await saveToken('customer', r.token);
      onLogin(r.user);
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title={reg ? 'Create account' : 'Login'} />
      <Screen>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 4 }}>
          {[['login', 'Login'], ['reg', 'Create account']].map(([k, l]) => <TouchableOpacity key={k} onPress={() => { setMode(k); setErr(''); }} style={[s.pill, { flex: 1, alignItems: 'center' }, mode === k && { backgroundColor: C.navy, borderColor: C.navy }]}><Text style={{ color: mode === k ? '#fff' : C.navy, fontWeight: '800' }}>{l}</Text></TouchableOpacity>)}
        </View>
        <Field label="Mobile number" req value={mobile} onChangeText={setMobile} keyboardType="phone-pad" placeholder="98XXX XXXXX" maxLength={14} />
        {reg ? (
          <>
            <Field label="Full name" req value={name} onChangeText={setName} placeholder="Suresh Kumar" />
            <Field label="Email (optional)" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
            <Field label="City / District" req value={city} onChangeText={setCity} placeholder="Bhubaneswar, Khordha" />
          </>
        ) : null}
        <Field label="Password" req value={password} onChangeText={setPassword} secureTextEntry placeholder={reg ? 'Create a password (min 4)' : 'Password'} />
        {reg ? <Check value={agree} onChange={setAgree} label="I agree to the Terms & Privacy Policy" /> : null}
        {reg ? <Text style={{ backgroundColor: C.yellow, padding: 8, borderRadius: 8, marginTop: 10, fontSize: 12.5 }}>No Aadhaar / PAN needed to create account</Text> : null}
        <ErrorText text={err} />
        <Btn title={reg ? 'Create account' : 'Login'} onPress={go} loading={busy} style={{ marginTop: 16 }} />
        {!reg ? <TouchableOpacity onPress={() => Linking.openURL('tel:' + PHONE)}><Text style={{ color: C.muted, textAlign: 'center', marginTop: 14 }}>Forgot password? <Text style={{ color: C.navy, fontWeight: '800' }}>Call {PHONE}</Text></Text></TouchableOpacity> : null}
        <TouchableOpacity onPress={() => nav.push('StaffLogin')} style={{ marginTop: 40 }}><Text style={{ color: C.muted, textAlign: 'center' }}>Anisha staff? <Text style={{ color: C.navy, fontWeight: '800' }}>Staff login →</Text></Text></TouchableOpacity>
      </Screen>
    </View>
  );
}

export function ChangePassword({ nav, params = {} }) {
  const [cur, setCur] = useState(''); const [nw, setNw] = useState(''); const [nw2, setNw2] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const save = async () => {
    if (nw !== nw2) return setErr('New passwords do not match');
    setBusy(true); setErr('');
    try { await api(params.staff ? '/staff/me/password' : '/me/password', { method: 'POST', body: { current: cur, next: nw } }); notify('Password changed ✓'); nav.pop(); } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <View style={{ flex: 1 }}><Header title="Change password" onBack={nav.pop} />
      <Screen>
        <Field label="Current password" value={cur} onChangeText={setCur} secureTextEntry />
        <Field label="New password" value={nw} onChangeText={setNw} secureTextEntry placeholder="Min 4 characters" />
        <Field label="Confirm new password" value={nw2} onChangeText={setNw2} secureTextEntry />
        <ErrorText text={err} />
        <Btn title="Save password" onPress={save} loading={busy} style={{ marginTop: 16 }} />
      </Screen>
    </View>
  );
}

// ---------------------------------------------------------------- main tabs
export function CustomerMain({ nav, user, onLogout }) {
  const { t } = useT();
  const [tab, setTab] = useState('home');
  const tabs = [['home', '🏠', t('nav.home')], ['apps', '📋', t('nav.my_apps')], ['alerts', '🔔', t('nav.alerts')], ['support', '💬', t('nav.support')], ['profile', '👤', t('nav.profile')]];
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ flex: 1 }}>
        {tab === 'home' && <Home nav={nav} user={user} goTab={setTab} />}
        {tab === 'apps' && <MyApps nav={nav} />}
        {tab === 'alerts' && <Alerts />}
        {tab === 'support' && <Support nav={nav} />}
        {tab === 'profile' && <Profile nav={nav} onLogout={onLogout} />}
      </View>
      <TabBar tabs={tabs} cur={tab} onChange={setTab} />
    </View>
  );
}

function TopBrand({ nav }) {
  const { t } = useT();
  return (
    <View style={{ backgroundColor: '#fff', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderColor: C.line }}>
      <Logo size={36} />
      <View style={{ flex: 1 }}><Brand small /><Text style={{ fontSize: 10.5, color: C.muted }} numberOfLines={1}>{t('app.tagline')}</Text></View>
    </View>
  );
}

function Home({ nav, user, goTab }) {
  const { t, lang } = useT();
  const [cats, setCats] = useState(null);
  const [apps, setApps] = useState([]);
  const [offer, setOffer] = useState(null);
  const [q, setQ] = useState('');
  useEffect(() => {
    api(`/catalog?app=1&lang=${lang}`).then(setCats).catch(() => setCats([]));
    api('/me/applications').then(setApps).catch(() => {});
    api('/content').then((c) => setOffer(c.offer_banner)).catch(() => {});
  }, [lang]);
  const hits = q.length > 1 && cats ? cats.flatMap((c) => c.services).filter((x) => (x.name + ' ' + x.name_en).toLowerCase().includes(q.toLowerCase())).slice(0, 8) : [];
  return (
    <View style={{ flex: 1 }}>
      <TopBrand nav={nav} />
      <Screen>
        <Text style={{ fontSize: 22, fontWeight: '900', color: C.ink }}>{t('home.hello')}, {String(user.name || '').split(' ')[0]}</Text>
        <Field value={q} onChangeText={setQ} placeholder={'🔍 ' + t('home.search')} />
        {hits.map((h) => <Card key={h.slug} onPress={() => nav.push('Service', { slug: h.slug })} style={{ marginTop: 6, marginBottom: 0, padding: 12 }}><Text style={{ fontWeight: '700', color: C.navy }}>{h.name}</Text></Card>)}
        {!cats ? <Loading /> : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 16, marginHorizontal: -5 }}>
            {cats.map((c) => (
              <TouchableOpacity key={c.slug} onPress={() => nav.push('Category', { cat: c })} style={{ width: '33.33%', padding: 5 }}>
                <View style={{ backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: C.line, alignItems: 'center', paddingVertical: 14, paddingHorizontal: 4, minHeight: 96 }}>
                  <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 22 }}>{ICON[c.slug] || '📌'}</Text></View>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: C.ink, textAlign: 'center', marginTop: 6 }} numberOfLines={2}>{c.name}</Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )}
        {offer ? (
          <TouchableOpacity onPress={() => offer.service && nav.push('Service', { slug: offer.service })} style={{ backgroundColor: C.navy, borderRadius: 14, padding: 16, marginTop: 12 }}>
            <Text style={{ color: C.gold, fontWeight: '900', fontSize: 11, letterSpacing: 1 }}>{t('home.special_offer')}</Text>
            <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16, marginTop: 4 }}>{offer.text}</Text>
          </TouchableOpacity>
        ) : null}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 20, marginBottom: 8 }}>
          <Text style={s.h2}>{t('home.my_apps')}</Text>
          <TouchableOpacity onPress={() => goTab('apps')}><Text style={{ color: C.gold, fontWeight: '800' }}>{t('home.view_all')}</Text></TouchableOpacity>
        </View>
        {apps.slice(0, 3).map((a) => <AppRow key={a.id} a={a} onPress={() => nav.push('Track', { id: a.id })} />)}
        {!apps.length ? <Empty text="No applications yet — choose a service above." /> : null}
      </Screen>
    </View>
  );
}

function AppRow({ a, onPress }) {
  return (
    <Card onPress={onPress}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ fontWeight: '800', color: C.ink }}>{a.app_no}</Text><Badge text={a.status} />
      </View>
      <Text style={[s.muted, { marginTop: 4 }]}>{a.service_name} · {fdate(a.submitted_at)}</Text>
      {a.staff_name ? <Text style={[s.muted, { marginTop: 2 }]}>👤 {a.staff_name}  <Text style={{ color: C.navy, fontWeight: '700' }}>View details ›</Text></Text> : null}
    </Card>
  );
}

// ---------------------------------------------------------------- catalog
export function Category({ nav, params }) {
  const { t } = useT();
  const c = params.cat;
  return (
    <View style={{ flex: 1 }}>
      <Header title={c.name} onBack={nav.pop} />
      <Screen>
        <Text style={[s.muted, { marginBottom: 10 }]}>{c.services.length} services</Text>
        {c.services.map((x) => (
          <Card key={x.slug} onPress={() => nav.push('Service', { slug: x.slug })} style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '800', color: C.ink, fontSize: 15 }}>{x.name}</Text>
              <Text style={s.muted}>{x.who_can_apply || x.rate_text || x.processing_time || ''}</Text>
            </View>
            <Btn title={t('btn.apply').split(' ')[0]} small onPress={() => nav.push('Service', { slug: x.slug })} />
          </Card>
        ))}
      </Screen>
    </View>
  );
}

export function Service({ nav, params }) {
  const { t, lang } = useT();
  const [sv, setSv] = useState(null);
  useEffect(() => { api(`/services/${params.slug}?lang=${lang}`).then(setSv).catch((e) => notify(e.message)); }, []);
  if (!sv) return <View style={{ flex: 1 }}><Header title="" onBack={nav.pop} /><Loading /></View>;
  const fee = Number(sv.fee);
  return (
    <View style={{ flex: 1 }}>
      <Header title={sv.name} onBack={nav.pop} />
      <Screen>
        <Text style={{ fontSize: 22, fontWeight: '900', color: C.ink }}>{sv.name}</Text>
        <Text style={s.muted}>{sv.category_slug === 'loans' ? 'Through partner banks / NBFCs' : sv.tagline || sv.category_name}</Text>
        <Card style={{ marginTop: 14 }}><Text style={s.h2}>About</Text><Text style={{ color: C.ink, lineHeight: 20 }}>{sv.about}</Text></Card>
        {sv.eligibility || sv.who_can_apply ? <Card><Text style={s.h2}>Eligibility</Text><Text style={{ color: C.ink }}>{sv.eligibility || sv.who_can_apply}</Text></Card> : null}
        <Card><Text style={s.h2}>Documents required</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{sv.documents.map((d) => <View key={d} style={{ backgroundColor: C.bg, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 }}><Text style={{ fontSize: 12.5, fontWeight: '600' }}>{d}</Text></View>)}</View></Card>
        <Card>
          <Text style={s.h2}>Service charges</Text>
          {fee > 0 ? <Text style={{ fontSize: 22, fontWeight: '900', color: C.navy }}>{inr(fee)} <Text style={{ fontSize: 13, color: C.muted, fontWeight: '600' }}>+ GST</Text></Text> : <Text style={{ fontWeight: '800', color: C.green }}>{sv.rate_text || 'Free assistance'}</Text>}
          <Text style={s.muted}>Indicative — shown before you pay · {sv.processing_time}</Text>
        </Card>
        {sv.compliance_note ? <Text style={{ backgroundColor: C.yellow, padding: 10, borderRadius: 10, fontSize: 12.5 }}>⚖ {sv.compliance_note}{sv.category_slug === 'loans' ? ' Processing time may vary.' : ''}</Text> : null}
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
          <Btn title={t('btn.apply')} style={{ flex: 1 }} onPress={() => nav.push('ApplyForm', { sv })} />
          <Btn title={t('btn.contact_support')} kind="ghost" style={{ flex: 1 }} onPress={() => Linking.openURL(`https://wa.me/${WA}?text=${encodeURIComponent('Hi, I need help with ' + sv.name_en)}`)} />
        </View>
      </Screen>
    </View>
  );
}

// ---------------------------------------------------------------- apply: form → documents → review → submit
export function ApplyForm({ nav, params }) {
  const sv = params.sv;
  const [form, setForm] = useState({});
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState('');
  const needsConsent = ['loans', 'insurance', 'investment'].includes(sv.category_slug);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const next = () => {
    for (const f of sv.fields) if (f.required && !f.condition_text && (form[f.field_key] === undefined || form[f.field_key] === '' || form[f.field_key] === false)) return setErr(`${f.label} is required`);
    if (needsConsent && !consent) return setErr('Please give consent to share details with partners');
    nav.push('ApplyDocs', { sv, form, consent });
  };
  return (
    <View style={{ flex: 1 }}>
      <Header title="Application form" onBack={nav.pop} />
      <Screen>
        <Text style={s.muted}>{sv.name} · step 1 of 3</Text>
        {sv.fields.map((f) => {
          const label = f.label + (f.condition_text ? ` (${f.condition_text})` : '');
          if (f.type === 'dropdown') return <Select key={f.field_key} label={label} req={f.required && !f.condition_text} value={form[f.field_key]} options={f.options} onChange={(v) => set(f.field_key, v)} />;
          if (f.type === 'checkbox') return <Check key={f.field_key} label={f.label} value={!!form[f.field_key]} onChange={(v) => set(f.field_key, v)} />;
          return <Field key={f.field_key} label={label} req={f.required && !f.condition_text} value={String(form[f.field_key] || '')} onChangeText={(v) => set(f.field_key, v)}
            keyboardType={['amount', 'number'].includes(f.type) ? 'numeric' : 'default'} multiline={f.type === 'textarea'} placeholder={f.type === 'amount' ? '₹' : f.type === 'date' ? 'YYYY-MM-DD' : ''} />;
        })}
        {needsConsent ? <Check value={consent} onChange={setConsent} label={`I consent to share my details with partner ${sv.category_slug === 'loans' ? 'lenders' : 'companies'}`} /> : null}
        <ErrorText text={err} />
        <Btn title="Next: Documents" onPress={next} style={{ marginTop: 18 }} />
      </Screen>
    </View>
  );
}

async function pickFile(source) {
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

function DocPickRow({ name, asset, onPick, onDelete, status }) {
  const [open, setOpen] = useState(false);
  const choose = async (src) => { setOpen(false); const a = await pickFile(src); if (a) { if (a.fileSize && a.fileSize > 10 * 1024 * 1024) return notify('File too large (max 10 MB)'); onPick(a); } };
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Text style={{ fontSize: 20 }}>{asset || status ? '✅' : '📄'}</Text>
        <View style={{ flex: 1 }}><Text style={{ fontWeight: '800', color: C.ink }}>{name}</Text><Text style={s.muted} numberOfLines={1}>{asset ? (asset.fileName || asset.name || 'photo') : status || 'Pending'}</Text></View>
        {asset && onDelete ? <TouchableOpacity onPress={onDelete}><Text style={{ color: C.red, fontWeight: '700', marginRight: 8 }}>Delete</Text></TouchableOpacity> : null}
        <Btn title={asset || status ? 'Replace' : 'Upload'} kind="light" small onPress={() => setOpen(!open)} />
      </View>
      {open ? (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          {[['camera', '📷 Camera'], ['gallery', '🖼 Gallery'], ['pdf', '📄 PDF']].map(([k, l]) => <Btn key={k} title={l} kind="ghost" small style={{ flex: 1 }} onPress={() => choose(k)} />)}
        </View>
      ) : null}
    </Card>
  );
}

export function ApplyDocs({ nav, params }) {
  const { sv } = params;
  const [files, setFiles] = useState({});
  return (
    <View style={{ flex: 1 }}>
      <Header title="Upload documents" onBack={nav.pop} />
      <Screen>
        <Text style={[s.muted, { marginBottom: 10 }]}>{sv.name} · Clear photo from phone is fine</Text>
        {sv.documents.map((d) => <DocPickRow key={d} name={d} asset={files[d]} onPick={(a) => setFiles((f) => ({ ...f, [d]: a }))} onDelete={() => setFiles((f) => { const x = { ...f }; delete x[d]; return x; })} />)}
        <Text style={[s.muted, { textAlign: 'center', marginVertical: 8 }]}>🔒 Stored privately · encrypted · only your assigned staff can view</Text>
        <Btn title="Next: Review" onPress={() => nav.push('ApplyReview', { ...params, files })} />
        <Text style={[s.muted, { textAlign: 'center', marginTop: 8 }]}>You can also upload later from My Applications</Text>
      </Screen>
    </View>
  );
}

export function ApplyReview({ nav, params }) {
  const { sv, form, consent, files } = params;
  const [me, setMe] = useState(null);
  const [decl, setDecl] = useState(false);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [progress, setProgress] = useState('');
  useEffect(() => { api('/me').then(setMe).catch(() => {}); }, []);
  const amount = form.loan_amount || form.amount;
  const submit = async () => {
    if (!decl) return setErr('Please accept the declaration');
    setBusy(true); setErr('');
    try {
      const r = await api('/me/applications', { method: 'POST', body: { service_id: sv.id, form_data: form, declaration: true, consent_partner: consent, source: 'app' } });
      const list = Object.entries(files);
      for (let i = 0; i < list.length; i++) {
        setProgress(`Uploading documents ${i + 1}/${list.length}…`);
        try { await upload(`/me/applications/${r.id}/documents`, list[i][1], { doc_type: list[i][0] }); } catch (e) { /* continue; user can retry from Track */ }
      }
      nav.reset([['CustomerMain'], ['Success', { id: r.id, app_no: r.app_no, service: sv.name, at: new Date() }]]);
    } catch (e) { setErr(e.message); setBusy(false); }
  };
  return (
    <View style={{ flex: 1 }}>
      <Header title="Review & submit" onBack={nav.pop} />
      <Screen>
        <Card>
          <Row k="Name" v={me ? me.name : '…'} /><Row k="Mobile" v={me ? me.mobile : '…'} /><Row k="District" v={me ? me.district || '—' : '…'} />
          <Row k="Service" v={sv.name} />{amount ? <Row k="Amount" v={inr(amount)} /> : null}
        </Card>
        <Card><Text style={s.h2}>Documents ({Object.keys(files).length})</Text><Text style={{ color: C.ink }}>{Object.keys(files).map((k) => '✓ ' + k).join('   ') || 'None yet — you can upload later'}</Text></Card>
        <Check value={decl} onChange={setDecl} label={`I declare the information is true.${sv.category_slug === 'loans' ? ' I understand approval depends on the lender.' : ''}`} />
        <ErrorText text={err} />
        {progress ? <Text style={[s.muted, { marginTop: 8 }]}>{progress}</Text> : null}
        <Btn title="Submit Request" onPress={submit} loading={busy} style={{ marginTop: 18 }} />
      </Screen>
    </View>
  );
}

export function Success({ nav, params }) {
  return (
    <Screen style={{ alignItems: 'center', paddingTop: 70 }}>
      <View style={{ width: 90, height: 90, borderRadius: 45, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontSize: 46, fontWeight: '900' }}>✓</Text></View>
      <Text style={{ fontSize: 24, fontWeight: '900', color: C.ink, marginTop: 18 }}>Request submitted!</Text>
      <Card style={{ width: '100%', marginTop: 20 }}>
        <Row k="Application ID" v={params.app_no} bold /><Row k="Submitted" v={fdate(params.at, true)} /><Row k="Service" v={params.service} />
      </Card>
      <Text style={[s.muted, { textAlign: 'center' }]}>Our team will call you within 1 working day.</Text>
      <Btn title="Track Application" style={{ width: '100%', marginTop: 20 }} onPress={() => nav.replace('Track', { id: params.id })} />
      <Btn title="Back to Home" kind="ghost" style={{ width: '100%', marginTop: 10 }} onPress={nav.pop} />
    </Screen>
  );
}

// ---------------------------------------------------------------- my apps / tracking / payment
function MyApps({ nav }) {
  const [list, setList] = useState(null);
  useEffect(() => { api('/me/applications').then(setList).catch(() => setList([])); }, []);
  return (
    <View style={{ flex: 1 }}>
      <Header title="My Applications" />
      {!list ? <Loading /> : <Screen>{list.map((a) => <AppRow key={a.id} a={a} onPress={() => nav.push('Track', { id: a.id })} />)}{!list.length ? <Empty text="No applications yet" /> : null}</Screen>}
    </View>
  );
}

export function Track({ nav, params }) {
  const [a, setA] = useState(null);
  const load = useCallback(() => api('/me/applications/' + params.id).then(setA).catch((e) => notify(e.message)), [params.id]);
  useEffect(() => { load(); }, [load]);
  if (!a) return <View style={{ flex: 1 }}><Header title="Track application" onBack={nav.pop} /><Loading /></View>;
  const bad = ['Rejected', 'Cancelled'].includes(a.status);
  const idx = FLOW.indexOf(a.status);
  const required = Array.from(new Set([...(a.pending_docs || []), ...(a.service_documents || [])]));
  const paid = a.payments.find((p) => p.status === 'Paid');
  return (
    <View style={{ flex: 1 }}>
      <Header title="Track application" onBack={nav.pop} />
      <Screen>
        <Text style={{ fontWeight: '900', fontSize: 16, color: C.ink }}>{a.app_no} · {a.service_name}</Text>
        {a.staff_name ? <Text style={s.muted}>RM: {a.staff_name}{a.partner_name ? ' · Partner: ' + a.partner_name : ''}</Text> : null}
        <Card style={{ marginTop: 12 }}>
          {[...FLOW, ...(bad ? [a.status] : [])].map((st, i) => {
            const h = a.history.filter((x) => x.status === st).pop();
            const done = bad ? !!h : i < idx || a.status === 'Completed';
            const cur = !bad && i === idx && a.status !== 'Completed';
            const warn = cur && st === 'Documents Required';
            return (
              <View key={st} style={{ flexDirection: 'row', gap: 12, minHeight: 44 }}>
                <View style={{ alignItems: 'center' }}>
                  <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: done ? C.green : warn ? C.gold : cur ? C.navy : (st === a.status && bad) ? C.red : '#e1e4ee', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontWeight: '900', fontSize: 12 }}>{done ? '✓' : warn ? '!' : ''}</Text></View>
                  {i < FLOW.length - 1 + (bad ? 1 : 0) ? <View style={{ width: 2, flex: 1, backgroundColor: done ? C.green : '#e1e4ee' }} /> : null}
                </View>
                <View style={{ flex: 1, paddingBottom: 10 }}>
                  <Text style={{ fontWeight: done || cur ? '800' : '600', color: done || cur ? C.ink : C.muted }}>{st}</Text>
                  {h ? <Text style={s.muted}>{fdate(h.created_at, true)}{h.actor && h.actor !== 'System' && h.actor !== 'Customer' ? ' · ' + h.actor : ''}</Text> : null}
                </View>
              </View>
            );
          })}
        </Card>
        {a.customer_remark ? <Text style={{ backgroundColor: C.yellow, padding: 10, borderRadius: 10, marginBottom: 12 }}>Remark: {a.customer_remark}{a.staff_name ? ' — ' + a.staff_name : ''}</Text> : null}
        {a.pending_docs.length ? <Card style={{ borderColor: C.gold }}><Text style={s.h2}>Pending from you</Text>{a.pending_docs.map((d) => <Text key={d}>• {d}</Text>)}</Card> : null}
        <Text style={[s.h2, { marginTop: 6 }]}>Documents</Text>
        {required.map((d) => {
          const u = a.documents.find((x) => x.doc_type === d);
          const locked = u && ['Verified', 'Final'].includes(u.status);
          return locked ? <Card key={d} onPress={u.has_file ? () => openDocument(u.id).catch((e) => notify(e.message)) : undefined}><View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ fontWeight: '700' }}>✅ {d}{u.has_file ? '  👁' : ''}</Text><Badge text={u.status} /></View></Card>
            : <DocPickRow key={d} name={d} status={u ? `${u.original_name} · ${u.status}${u.remark ? ' — ' + u.remark : ''}` : null}
              onPick={async (asset) => { try { await upload(`/me/applications/${a.id}/documents`, asset, { doc_type: d }); notify('Uploaded ✓'); load(); } catch (e) { notify(e.message); } }} />;
        })}
        {a.documents.filter((x) => !required.includes(x.doc_type)).map((u) => (
          <Card key={u.id} onPress={u.has_file ? () => openDocument(u.id).catch((e) => notify(e.message)) : undefined}><View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ fontWeight: '700' }}>📄 {u.doc_type}{u.has_file ? '  👁 View' : ''}</Text><Badge text={u.status} /></View></Card>
        ))}
        {Number(a.fee) > 0 && !paid && !bad ? <Btn title={`Pay service fee ${inr(a.fee)} + GST`} kind="navy" style={{ marginTop: 10 }} onPress={() => nav.push('Payment', { a })} /> : null}
        {paid ? <Text style={{ color: C.green, fontWeight: '800', marginTop: 10 }}>✓ Fee paid · Receipt {paid.receipt_no}</Text> : null}
      </Screen>
    </View>
  );
}

export function Payment({ nav, params }) {
  const { a } = params;
  const fee = Number(a.fee); const gst = Math.round(fee * 18) / 100;
  const [mode, setMode] = useState('UPI'); const [busy, setBusy] = useState(false); const [utr, setUtr] = useState('');
  const pi = usePayInfo();
  const pay = async () => {
    if (mode === 'UPI' && pi && (pi.upi_id || pi.qr_url) && utr.trim().length < 6) return notify('After paying, enter the UTR / reference number shown in your UPI app');
    setBusy(true);
    try { const r = await api(`/me/applications/${a.id}/pay`, { method: 'POST', body: { mode, reference: mode === 'UPI' ? utr.trim() : '' } }); notify(r.message); nav.pop(); } catch (e) { notify(e.message); }
    setBusy(false);
  };
  return (
    <View style={{ flex: 1 }}>
      <Header title="Payment" onBack={nav.pop} />
      <Screen>
        <Text style={s.muted}>{a.app_no}</Text>
        <Card style={{ marginTop: 8 }}><Row k={`${a.service_name} — service fee`} v={inr(fee)} /><Row k="GST @18%" v={inr(gst)} /><Row k="Total payable" v={inr(fee + gst)} bold /></Card>
        <Text style={s.h2}>Pay with</Text>
        {[['UPI', '📱 UPI'], ['Card / Net banking', '💳 Card / Net banking'], ['Pay at office', '🏢 Pay at office']].map(([k, l]) => (
          <TouchableOpacity key={k} onPress={() => setMode(k)} style={[s.card, { flexDirection: 'row', justifyContent: 'space-between' }, mode === k && { borderColor: C.gold, borderWidth: 2 }]}><Text style={{ fontWeight: '700' }}>{l}</Text><Text>{mode === k ? '◉' : '○'}</Text></TouchableOpacity>
        ))}
        {mode === 'UPI' ? (
          <View>
            <Text style={[s.h2, { marginTop: 6 }]}>1. Pay {inr(fee + gst)} by UPI</Text>
            <PayBox p={pi} amount={fee + gst} note={a.app_no} notify={notify} />
            {pi && (pi.upi_id || pi.qr_url) ? <>
              <Text style={s.h2}>2. Enter UTR / reference number</Text>
              <Field value={utr} onChangeText={setUtr} placeholder="12-digit UTR from your UPI app" autoCapitalize="characters" style={{ marginTop: 0 }} />
            </> : null}
          </View>
        ) : null}
        <Text style={{ backgroundColor: C.yellow, padding: 10, borderRadius: 10, fontSize: 12.5, marginTop: 10 }}>Only Anisha service fees are collected here. Loan EMIs / repayments are paid directly to your lender.</Text>
        <Btn title={mode === 'UPI' ? 'I have paid — submit' : mode === 'Pay at office' ? 'Confirm — I will pay at office' : 'Request payment link'} onPress={pay} loading={busy} style={{ marginTop: 16 }} />
        <Text style={[s.muted, { textAlign: 'center', marginTop: 8 }]}>Receipt appears here after our team verifies the payment</Text>
      </Screen>
    </View>
  );
}

// ---------------------------------------------------------------- alerts / support / profile
function Alerts() {
  const [list, setList] = useState(null);
  useEffect(() => { api('/me/notifications').then((l) => { setList(l); api('/me/notifications/read', { method: 'POST' }).catch(() => {}); }).catch(() => setList([])); }, []);
  const ic = { application: '📋', document: '📄', insurance: '🛡', due_date: '📅', announcement: '📢', payment: '🧾' };
  return (
    <View style={{ flex: 1 }}>
      <Header title="Notifications" />
      {!list ? <Loading /> : <Screen>{list.map((n) => (
        <Card key={n.id} style={{ flexDirection: 'row', gap: 12 }}>
          <Text style={{ fontSize: 22 }}>{ic[n.type] || '🔔'}</Text>
          <View style={{ flex: 1 }}><Text style={{ fontWeight: n.read_at ? '700' : '900', color: C.ink }}>{n.title}</Text><Text style={s.muted}>{n.body}</Text><Text style={[s.muted, { fontSize: 11, marginTop: 2 }]}>{fdate(n.created_at, true)}</Text></View>
        </Card>
      ))}{!list.length ? <Empty text="No notifications" /> : null}</Screen>}
    </View>
  );
}

function Support() {
  const [apps, setApps] = useState([]); const [faqs, setFaqs] = useState([]);
  const [app, setApp] = useState(''); const [det, setDet] = useState(''); const [open, setOpen] = useState(-1);
  useEffect(() => { api('/me/applications').then(setApps).catch(() => {}); api('/content').then((c) => setFaqs(c.faqs || [])).catch(() => {}); }, []);
  const submit = async () => { try { const r = await api('/me/complaints', { method: 'POST', body: { application_id: app || null, details: det } }); notify('Complaint ' + r.cmp_no + ' submitted. We will get back to you.'); setDet(''); } catch (e) { notify(e.message); } };
  return (
    <View style={{ flex: 1 }}>
      <Header title="Contact & support" />
      <Screen>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {[['📞', 'Call Anisha', `tel:${PHONE}`], ['💬', 'WhatsApp', `https://wa.me/${WA}`], ['✉', 'Email', 'mailto:info.anishafinancial@gmail.com'], ['📍', 'Office address', 'https://anishafinancial.in/contact']].map(([i, l, u]) => (
            <TouchableOpacity key={l} onPress={() => Linking.openURL(u)} style={[s.card, { width: '47%', alignItems: 'center', marginBottom: 0 }]}><Text style={{ fontSize: 24 }}>{i}</Text><Text style={{ fontWeight: '700', marginTop: 4 }}>{l}</Text></TouchableOpacity>
          ))}
        </View>
        <Card style={{ marginTop: 14 }}>
          <Text style={s.h2}>Submit complaint</Text>
          <Select label="Related to" value={app} onChange={setApp} options={[['', 'General'], ...apps.map((a) => [a.id, a.app_no.slice(-6) + ' · ' + a.service_name])]} />
          <Field label="Details" value={det} onChangeText={setDet} multiline placeholder="Document upload failing…" />
          <Btn title="Submit" onPress={submit} style={{ marginTop: 12 }} />
        </Card>
        <Text style={s.h2}>FAQs</Text>
        {faqs.map((f, i) => (
          <Card key={i} onPress={() => setOpen(open === i ? -1 : i)}><Text style={{ fontWeight: '700' }}>{f.q} {open === i ? '–' : '›'}</Text>{open === i ? <Text style={[s.muted, { marginTop: 6 }]}>{f.a}</Text> : null}</Card>
        ))}
      </Screen>
    </View>
  );
}

function Profile({ nav, onLogout }) {
  const { lang } = useT();
  const [me, setMe] = useState(null);
  useEffect(() => { api('/me').then(setMe).catch(() => {}); }, []);
  if (!me) return <Loading />;
  const L = { en: 'English', hi: 'हिंदी', or: 'ଓଡ଼ିଆ' };
  const item = (i, l, right, onPress) => <TouchableOpacity onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 14, borderBottomWidth: 1, borderColor: C.line }}><Text style={{ width: 30, fontSize: 17 }}>{i}</Text><Text style={{ flex: 1, fontWeight: '600', color: C.ink }}>{l}</Text><Text style={s.muted}>{right} ›</Text></TouchableOpacity>;
  return (
    <Screen>
      <View style={{ alignItems: 'center', marginVertical: 14 }}>
        <View style={{ width: 70, height: 70, borderRadius: 35, backgroundColor: C.navy, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontSize: 24, fontWeight: '900' }}>{me.name.split(' ').map((x) => x[0]).join('').slice(0, 2).toUpperCase()}</Text></View>
        <Text style={{ fontSize: 19, fontWeight: '900', marginTop: 8 }}>{me.name}</Text><Text style={s.muted}>Customer ID: {me.code}</Text>
      </View>
      <Card>
        {item('👤', 'Personal details', '', () => nav.push('EditProfile', { me }))}
        {item('📍', 'Address', me.city || '', () => nav.push('EditProfile', { me }))}
        {item('🌐', 'Language', L[lang], () => nav.push('Language', { fromProfile: true }))}
        {item('🔑', 'Change password', '', () => nav.push('ChangePassword'))}
        {item('📋', 'My Applications', me.stats.total, () => nav.push('MyAppsScreen'))}
        {item('📁', 'My Documents', me.stats.documents, () => nav.push('MyDocs'))}
        {item('💳', 'Payment History', '', () => nav.push('Payments'))}
        {item('❓', 'Help & Support', '', () => Linking.openURL(`https://wa.me/${WA}`))}
        {item('🔒', 'Privacy Settings', '', () => Linking.openURL((BASE || '') + '/privacy-policy'))}
        {item('🗑', 'Delete Account Request', me.delete_requested_at ? 'Requested' : '', async () => {
          const go = async () => { const r = await api('/me/delete-request', { method: 'POST' }); notify(r.message); };
          if (Platform.OS === 'web') { if (window.confirm('Request deletion of your account?')) go(); } else Alert.alert('Delete account', 'Request deletion of your account?', [{ text: 'Cancel' }, { text: 'Request', style: 'destructive', onPress: go }]);
        })}
        {item('🚪', 'Logout', '', onLogout)}
      </Card>
    </Screen>
  );
}

export function EditProfile({ nav, params }) {
  const [p, setP] = useState(params.me);
  const set = (k) => (v) => setP({ ...p, [k]: v });
  const save = async () => { try { await api('/me', { method: 'PUT', body: p }); notify('Saved ✓'); nav.pop(); } catch (e) { notify(e.message); } };
  return (
    <View style={{ flex: 1 }}><Header title="Personal details" onBack={nav.pop} />
      <Screen>
        <Field label="Full name" value={p.name} onChangeText={set('name')} /><Field label="Email" value={p.email || ''} onChangeText={set('email')} autoCapitalize="none" />
        <Field label="City" value={p.city || ''} onChangeText={set('city')} /><Field label="District" value={p.district || ''} onChangeText={set('district')} />
        <Field label="PIN code" value={p.pin || ''} onChangeText={set('pin')} keyboardType="number-pad" /><Field label="Address" value={p.address || ''} onChangeText={set('address')} multiline />
        <Btn title="Save" onPress={save} style={{ marginTop: 16 }} />
      </Screen>
    </View>
  );
}

export function MyAppsScreen({ nav }) { return <View style={{ flex: 1 }}><Header title="" onBack={nav.pop} /><MyApps nav={nav} /></View>; }

export function MyDocs({ nav }) {
  const [list, setList] = useState(null);
  useEffect(() => { api('/me/documents').then(setList).catch(() => setList([])); }, []);
  return (
    <View style={{ flex: 1 }}><Header title="My Documents" onBack={nav.pop} />
      {!list ? <Loading /> : <Screen>{list.map((d) => <Card key={d.id} onPress={d.has_file ? () => openDocument(d.id).catch((e) => notify(e.message)) : undefined}><View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ fontWeight: '700', flex: 1 }}>📄 {d.doc_type}</Text><Badge text={d.status} /></View><Text style={s.muted}>{d.original_name} · {d.app_no}{d.has_file ? '   👁 View' : ''}</Text></Card>)}{!list.length ? <Empty text="No documents" /> : null}</Screen>}
    </View>
  );
}

export function Payments({ nav }) {
  const [list, setList] = useState(null);
  useEffect(() => { api('/me/payments').then(setList).catch(() => setList([])); }, []);
  return (
    <View style={{ flex: 1 }}><Header title="Payment History" onBack={nav.pop} />
      {!list ? <Loading /> : <Screen>{list.map((p) => <Card key={p.id}><View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ fontWeight: '800' }}>{p.receipt_no}</Text><Badge text={p.status} /></View><Text style={s.muted}>{p.service_name} · {p.app_no}</Text><Text style={{ fontWeight: '800', marginTop: 4 }}>{inr(p.total)} <Text style={s.muted}>({p.mode || '—'})</Text></Text></Card>)}{!list.length ? <Empty text="No payments yet" /> : null}</Screen>}
    </View>
  );
}
