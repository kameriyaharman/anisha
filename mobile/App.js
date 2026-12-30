import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { View, BackHandler, Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api, loadToken, saveToken, setKind } from './src/api';
import { LangCtx, makeT } from './src/i18n';
import { C } from './src/ui';
import * as Cu from './src/customer';
import * as St from './src/staff';
import * as Pay from './src/pay';

const SCREENS = {
  Language: Cu.Language, Onboarding: Cu.Onboarding, Category: Cu.Category, Service: Cu.Service, ApplyForm: Cu.ApplyForm, ApplyDocs: Cu.ApplyDocs,
  ApplyReview: Cu.ApplyReview, Success: Cu.Success, Track: Cu.Track, Payment: Cu.Payment, PayInfo: Pay.PayInfo, EditProfile: Cu.EditProfile, MyAppsScreen: Cu.MyAppsScreen,
  MyDocs: Cu.MyDocs, ChangePassword: Cu.ChangePassword, Payments: Cu.Payments, StaffApp: St.StaffApp, AddFollowup: St.AddFollowup, ShareLead: St.ShareLead, LeadDocs: St.LeadDocs,
};

export default function App() {
  const [ready, setReady] = useState(false);
  const [lang, setLangState] = useState('en');
  const [remote, setRemote] = useState(null);
  const [mode, setMode] = useState(null); // 'customer' | 'staff' | null
  const [user, setUser] = useState(null);
  const [stack, setStack] = useState([]);
  const [tick, setTick] = useState(0); // remount main tabs after returning

  const setLang = useCallback(async (l) => {
    setLangState(l); await AsyncStorage.setItem('lang', l);
    if (mode === 'customer') api('/me', { method: 'PUT', body: { language: l } }).catch(() => {});
  }, [mode]);

  useEffect(() => {
    (async () => {
      const t0 = Date.now();
      const l = await AsyncStorage.getItem('lang'); if (l) setLangState(l);
      api('/translations').then(setRemote).catch(() => {});
      const langSet = await AsyncStorage.getItem('lang_set');
      const lastMode = (await AsyncStorage.getItem('mode')) || 'customer';
      setKind(lastMode);
      const tok = await loadToken(lastMode);
      let first = [];
      let ok = false;
      if (tok) {
        try {
          const u = lastMode === 'staff' ? await api('/staff/me') : await api('/me');
          setUser(u); setMode(lastMode); ok = true;
        } catch (e) { await saveToken(lastMode, null); }
      }
      if (!ok) first = langSet ? [] : [['Language']];
      await new Promise((r) => setTimeout(r, Math.max(0, 1300 - (Date.now() - t0))));
      setStack(first);
      setReady(true);
    })();
  }, []);

  const nav = useMemo(() => ({
    push: (name, params) => setStack((s) => [...s, [name, params]]),
    pop: () => { setStack((s) => s.slice(0, -1)); setTick((x) => x + 1); },
    replace: (name, params) => setStack((s) => [...s.slice(0, -1), [name, params]]),
    reset: (list) => setStack(list.filter((x) => x[0] !== 'CustomerMain' && x[0] !== 'StaffMain')),
  }), []);

  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (stack.length) { nav.pop(); return true; } return false; });
    return () => sub.remove();
  }, [stack, nav]);

  const login = (kind) => async (u) => { setKind(kind); await AsyncStorage.setItem('mode', kind); setUser(u); setMode(kind); setStack([]); };
  const logout = async () => { await saveToken(mode, null); setUser(null); setMode(null); setStack([]); };

  const t = useMemo(() => makeT(lang, remote), [lang, remote]);
  const ctx = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);

  let content;
  if (!ready) content = <Cu.Splash />;
  else {
    const top = stack[stack.length - 1];
    if (top && top[0] === 'StaffLogin') content = <St.StaffLogin nav={nav} onLogin={login('staff')} />;
    else if (top && top[0] === 'Auth') content = <Cu.Auth nav={nav} onLogin={login('customer')} />;
    else if (top) { const S = SCREENS[top[0]]; content = <S nav={nav} params={top[1] || {}} />; }
    else if (mode === 'customer' && user) content = <Cu.CustomerMain key={tick} nav={nav} user={user} onLogout={logout} />;
    else if (mode === 'staff' && user) content = <St.StaffMain key={tick} nav={nav} user={user} onLogout={logout} />;
    else content = <Cu.Auth nav={nav} onLogin={login('customer')} />;
  }

  return (
    <SafeAreaProvider>
      <LangCtx.Provider value={ctx}>
        <SafeAreaView style={{ flex: 1, backgroundColor: ready ? '#fff' : C.navy }} edges={['top', 'bottom']}>
          <StatusBar style={ready ? 'dark' : 'light'} />
          <View style={{ flex: 1, maxWidth: Platform.OS === 'web' ? 480 : undefined, width: '100%', alignSelf: 'center' }}>{content}</View>
        </SafeAreaView>
      </LangCtx.Provider>
    </SafeAreaProvider>
  );
}
