import React, { lazy, Suspense, useEffect, useState } from 'react';
const AdminActions = lazy(() => import('./AdminActions.jsx'));
const Overview = lazy(() => import('./Overview.jsx'));
const Assistant = lazy(() => import('./Assistant.jsx'));
const Payments = lazy(() => import('./SupportWork.jsx').then((module) => ({ default: module.Payments })));
const Appeals = lazy(() => import('./SupportWork.jsx').then((module) => ({ default: module.Appeals })));
const Notifications = lazy(() => import('./SupportWork.jsx').then((module) => ({ default: module.Notifications })));
const EligibilityWork = lazy(() => import('./Workflow.jsx').then((module) => ({ default: module.EligibilityWork })));
const Workflow = lazy(() => import('./Workflow.jsx').then((module) => ({ default: module.Workflow })));
import { createRoot } from 'react-dom/client';
import { BrowserRouter, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Provider, useDispatch, useSelector } from 'react-redux';
import { configureStore, createSlice } from '@reduxjs/toolkit';
import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import {
  Alert, AppBar, Box, Button, Card, CardContent, CircularProgress, Container, CssBaseline,
  Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField,
  ThemeProvider, Toolbar, Typography, createTheme,
} from '@mui/material';

const theme = createTheme({
  palette: {
    primary: { main: '#12304A' },
    secondary: { main: '#0D9488' },
    background: { default: '#F5F7FA', paper: '#FFFFFF' },
    text: { primary: '#1E293B', secondary: '#64748B' },
    success: { main: '#16A34A' },
    warning: { main: '#D97706' },
    error: { main: '#DC2626' },
  },
  typography: { fontFamily: 'Inter, system-ui, sans-serif' },
  shape: { borderRadius: 10 },
});

const session = createSlice({
  name: 'session',
  initialState: null,
  reducers: {
    signedIn: (_state, action) => action.payload,
    signedOut: () => null,
  },
});

const baseQuery = fetchBaseQuery({
  baseUrl: '/',
  prepareHeaders(headers, { getState, arg }) {
    const token = getState().session?.accessToken;
    const url = typeof arg === 'string' ? arg : arg.url;
    if (token && !url.startsWith('api/auth/')) headers.set('Authorization', 'Bearer ' + token);
    return headers;
  },
});

async function authRequest(action, body, context, options) {
  const csrf = await baseQuery('api/auth/csrf', context, options);
  if (csrf.error) return csrf;
  return baseQuery({
    url: 'api/auth/' + action,
    method: 'POST',
    headers: { [csrf.data.headerName]: csrf.data.token },
    body,
  }, context, options);
}

let refreshInProgress;
const api = createApi({
  async baseQuery(args, context, options) {
    if (args.authAction) return authRequest(args.authAction, args.body, context, options);
    const result = await baseQuery(args, context, options);
    if (result.error?.status !== 401 || !context.getState().session) return result;
    refreshInProgress ??= authRequest('refresh', undefined, context, options)
      .then((refreshed) => {
        if (refreshed.data) context.dispatch(session.actions.signedIn(refreshed.data));
        else {
          context.dispatch(session.actions.signedOut());
          context.dispatch(api.util.resetApiState());
        }
        return refreshed;
      }).finally(() => { refreshInProgress = undefined; });
    const refreshed = await refreshInProgress;
    return refreshed.data ? baseQuery(args, context, options) : result;
  },
  tagTypes: ['Records'],
  endpoints: (build) => ({
    login: build.mutation({ query: (body) => ({ authAction: 'login', body }) }),
    refresh: build.mutation({ query: () => ({ authAction: 'refresh' }) }),
    logout: build.mutation({ query: () => ({ authAction: 'logout' }) }),
    records: build.query({ query: (path) => path, providesTags: ['Records'] }),
    writeRecord: build.mutation({ query: (request) => request, invalidatesTags: ['Records'] }),
    download: build.mutation({ query: (url) => ({ url, responseHandler: async (response) =>
      response.ok ? URL.createObjectURL(await response.blob()) : response.json() }) }),
    export: build.query({ query: (url) => ({ url, responseHandler: 'text' }) }),
  }),
});

const store = configureStore({
  reducer: { session: session.reducer, [api.reducerPath]: api.reducer },
  middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(api.middleware),
});

const pages = [
  { label: 'Payments', path: 'api/payments', workflow: 'payments', roles: ['ADMIN', 'PAYMENT_ANALYST', 'MEMBER', 'PROVIDER'] },
  { label: 'Appeals', path: 'api/appeals', workflow: 'appeals', roles: ['ADMIN', 'CLAIMS_ANALYST', 'MEMBER', 'PROVIDER'] },
  { label: 'Assistant', path: 'api/assistant', workflow: 'assistant', roles: ['ADMIN', 'CLAIMS_ANALYST', 'MEDICAL_REVIEWER'] },
  { label: 'Audit trail', path: 'api/audit', roles: ['ADMIN', 'AUDITOR'],
    columns: { occurredAt: 'Recorded at', action: 'Action', resourceType: 'Resource', resourceReference: 'Record reference' } },
  { label: 'Eligibility', path: 'api/eligibility', workflow: 'eligibility', roles: ['PROVIDER'] },
  { label: 'Authorizations', path: 'api/authorizations', workflow: 'authorizations', roles: ['ADMIN', 'PROVIDER', 'MEMBER', 'MEDICAL_REVIEWER'] },
  { label: 'Claims', path: 'api/claims', workflow: 'claims', roles: ['ADMIN', 'PROVIDER', 'MEMBER', 'CLAIMS_ANALYST', 'PAYMENT_ANALYST'] },
  { label: 'Members', path: 'api/members', roles: ['ADMIN', 'CLAIMS_ANALYST', 'MEDICAL_REVIEWER'],
    columns: { memberNumber: 'Member ID', givenName: 'First name', familyName: 'Last name', status: 'Status' } },
  { label: 'Providers', path: 'api/providers', roles: ['ADMIN', 'CLAIMS_ANALYST', 'MEDICAL_REVIEWER'],
    columns: { providerNumber: 'Provider ID', organization: 'Organization', specialty: 'Specialty', inNetwork: 'In network' } },
  { label: 'Policies', path: 'api/policies', roles: ['ADMIN', 'CLAIMS_ANALYST', 'MEDICAL_REVIEWER'],
    columns: { policyCode: 'Policy code', name: 'Plan name', revision: 'Revision', startsOn: 'Effective', endsOn: 'Expires', status: 'Status' } },
  { label: 'User accounts', path: 'api/users', roles: ['ADMIN'],
    columns: { displayName: 'Name', email: 'Email', active: 'Active' } },
  { label: 'My coverage', path: 'api/policies/mine', roles: ['MEMBER'],
    columns: { name: 'Plan', startsOn: 'Coverage starts', endsOn: 'Coverage ends', status: 'Policy status' } },
  { label: 'My dependents', path: 'api/members/me/dependents', roles: ['MEMBER'],
    columns: { memberNumber: 'Member ID', givenName: 'First name', familyName: 'Last name', relationship: 'Relationship' } },
  { label: 'My organizations', path: 'api/providers/mine', roles: ['PROVIDER'],
    columns: { providerNumber: 'Provider ID', organization: 'Organization', specialty: 'Specialty', inNetwork: 'In network' } },
];

function Logo() {
  return <Stack direction="row" spacing={1.2} alignItems="center">
    <Box aria-hidden sx={{ display: 'grid', placeItems: 'center', bgcolor: 'secondary.main',
      color: 'white', width: 34, height: 34, borderRadius: 2, fontSize: 26, lineHeight: 1 }}>+</Box>
    <Typography component="span" fontWeight={750} fontSize={21}>CareClaim</Typography>
  </Stack>;
}

const signInSchema = z.object({
  email: z.email('Enter a valid email address.').max(254),
  password: z.string().min(1, 'Enter your password.').max(72, 'Password is too long.'),
});

function SignIn() {
  const dispatch = useDispatch();
  const [login, state] = api.useLoginMutation();
  const [show, setShow] = useState(false);
  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(signInSchema),
  });
  async function submit(input) {
    const result = await login(input);
    if (result.data) {
      dispatch(api.util.resetApiState());
      dispatch(session.actions.signedIn(result.data));
    }
  }
        return <Box component="main" sx={{ display: 'grid', gridTemplateColumns: { md: 'minmax(320px, 2fr) 3fr' }, minHeight: '100vh' }}>
    <Stack sx={{ bgcolor: 'primary.main', color: 'white', p: { xs: 4, md: 8 }, justifyContent: 'space-between' }} spacing={6}>
      <Logo />
      <Box>
        <Typography component="p" variant="h3" sx={{ fontWeight: 750, maxWidth: 480 }}>
          Healthcare claims and prior authorization
        </Typography>
        <Typography sx={{ mt: 2, color: '#D7E4EC', maxWidth: 360 }}>
          Sign in to your CareClaim workspace using the account assigned to you.
        </Typography>
      </Box>
    </Stack>
    <Box sx={{ display: 'grid', placeItems: 'center', p: { xs: 3, md: 8 } }}>
      <Card variant="outlined" sx={{ width: '100%', maxWidth: 420 }}>
        <CardContent sx={{ p: { xs: 3, md: 5 } }}>
          <Stack component="form" spacing={2.5} onSubmit={handleSubmit(submit)} noValidate>
            <Typography component="h1" variant="h4" fontWeight={750}>Sign in</Typography>
            {state.error && <Alert severity="error">{state.error.status === 429
              ? 'Too many sign-in attempts. Try again in a few minutes.'
              : 'Sign-in failed. Check your credentials or try again.'}</Alert>}
            <TextField label="Email" type="email" autoComplete="username" required
              {...register('email')} error={!!errors.email} helperText={errors.email?.message} />
            <TextField label="Password" type={show ? 'text' : 'password'} autoComplete="current-password" required
              {...register('password')} error={!!errors.password} helperText={errors.password?.message} />
            <Button type="button" onClick={() => setShow(!show)} sx={{ alignSelf: 'flex-start' }}>
              {show ? 'Hide password' : 'Show password'}
            </Button>
            <Button variant="contained" size="large" type="submit" disabled={state.isLoading}>
              {state.isLoading ? 'Signing in…' : 'Sign in'}
            </Button>
          </Stack>
        </CardContent>
      </Card>
    </Box>
  </Box>;
}

function Records({ page }) {
  const { currentData, isFetching, isError } = api.useRecordsQuery(page.path);
  const [coverage, selectCoverage] = useState(null);
  const benefitPath = 'api/policies/mine/' + coverage + '/benefits';
  const benefits = api.useRecordsQuery(benefitPath, { skip: coverage === null });
  const rows = currentData?.items ?? currentData ?? [];
  const columns = Object.entries({ ...page.columns, id: 'Reference' });
  if (isFetching && !currentData) return <CircularProgress aria-label={'Loading ' + page.label} />;
  if (isError) return <Alert severity="error">Could not load {page.label.toLowerCase()}.</Alert>;
  if (!rows.length) return <Alert severity="info">No records available.</Alert>;
  return <Stack spacing={2}><TableContainer component={Card} variant="outlined">
    <Table aria-label={page.label}>
      <TableHead sx={{ bgcolor: '#EAF0F5' }}><TableRow>
        {columns.map(([key, label]) => <TableCell key={key} scope="col"><strong>{label}</strong></TableCell>)}
        {page.path.endsWith('/policies/mine') && <TableCell scope="col"><strong>Benefits</strong></TableCell>}
      </TableRow></TableHead>
      <TableBody>{rows.map((row) => <TableRow hover key={row.id}>
        {columns.map(([key]) => <TableCell key={key}>{typeof row[key] === 'boolean'
          ? (row[key] ? 'Yes' : 'No') : (row[key] ?? '—')}</TableCell>)}
        {page.path.endsWith('/policies/mine') && <TableCell>
          <Button onClick={() => selectCoverage(row.id)}>View benefits</Button>
        </TableCell>}
      </TableRow>)}</TableBody>
    </Table>
  </TableContainer>
  {coverage && <Card variant="outlined"><CardContent>
    <Typography component="h2" variant="h6">Coverage benefits</Typography>
    {benefits.isFetching && <CircularProgress size={24} aria-label="Loading benefits" />}
    {benefits.isError && <Alert severity="error">Could not load coverage benefits.</Alert>}
    {benefits.currentData?.map((benefit) => <Box key={benefit.procedureCode} sx={{ py: 1 }}>
      <Typography fontWeight={650}>{benefit.category} · {benefit.procedureCode}</Typography>
      <Typography color="text.secondary">{benefit.covered ? 'Covered' : 'Excluded'} · {benefit.authorizationRequired ? 'Prior authorization required' : 'No prior authorization required'}</Typography>
    </Box>)}
  </CardContent></Card>}
  </Stack>;
}

function Profile({ onReset }) {
  const { data, isError, isFetching } = api.useRecordsQuery('api/users/me');
  const [writeRecord, state] = api.useWriteRecordMutation();
  async function changePassword(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const result = await writeRecord({ url: 'api/users/me/password', method: 'POST',
      body: { current: form.get('current'), replacement: form.get('replacement') } });
    if (!result.error) onReset();
  }
  if (isFetching) return <CircularProgress aria-label="Loading profile" />;
  if (isError) return <Alert severity="error">Could not load your profile.</Alert>;
  return <Card variant="outlined"><CardContent>
    <Stack spacing={2} component="form" onSubmit={changePassword} sx={{ maxWidth: 420 }}>
      <Typography variant="h6" component="h2">{data?.displayName}</Typography>
      <Typography color="text.secondary">{data?.email}</Typography>
      <TextField required name="current" label="Current password" type="password" autoComplete="current-password" />
      <TextField required name="replacement" label="New password" type="password" autoComplete="new-password"
        slotProps={{ htmlInput: { minLength: 12, maxLength: 72 } }} />
      {state.isError && <Alert severity="error">{state.error.data?.detail ?? 'Could not change your password.'}</Alert>}
      <Button type="submit" variant="contained" disabled={state.isLoading}>Change password</Button>
    </Stack>
  </CardContent></Card>;
}

function Workspace({ account }) {
  const dispatch = useDispatch();
  const [writeRecord] = api.useWriteRecordMutation();
  const [logout, logoutState] = api.useLogoutMutation();
  const [exitError, setExitError] = useState(false);
  const routes = pages.filter((page) => page.roles.some((role) => account.roles.includes(role)));
  const navigate = useNavigate();
  const location = useLocation();
  const selected = location.pathname.startsWith('/workspace/') ? decodeURI(location.pathname.slice(11)) : undefined;
  function select(path) {
    navigate(path ? '/workspace/' + path : '/');
  }
  const notifications = api.useRecordsQuery('api/notifications', { pollingInterval: 30000 });
  const active = routes.find((page) => page.path === selected);

  async function signOut() {
    setExitError(false);
    const result = await logout();
    if (result.error) {
      setExitError(true);
      return;
    }
    dispatch(session.actions.signedOut());
    dispatch(api.util.resetApiState());
  }
  return <>
    <AppBar position="static"><Toolbar sx={{ justifyContent: 'space-between', gap: { xs: 0.5, sm: 2 }, flexWrap: 'wrap', py: { xs: 0.75, sm: 0 } }}>
      <Logo />
      <Stack direction="row" spacing={{ xs: 0.25, sm: 2 }} alignItems="center">
        <Typography sx={{ display: { xs: 'none', sm: 'block' } }}>{account.displayName}</Typography>
        <Button color="inherit" onClick={() => select('notifications')} aria-label="Notifications">
          Notifications {notifications.data?.unread > 0 && '(' + notifications.data.unread + ')'}
        </Button>
        <Button color="inherit" onClick={() => select('profile')}>Profile</Button>
        <Button color="inherit" disabled={logoutState.isLoading} onClick={signOut}>Sign out</Button>
      </Stack>
    </Toolbar></AppBar>
    <Box sx={{ display: 'grid', minHeight: 'calc(100vh - 64px)', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '230px minmax(0, 1fr)' } }}>
      <Stack component="nav" aria-label="Workspace" direction={{ xs: 'row', md: 'column' }} spacing={1}
        sx={{ p: 2, minWidth: 0, overflowX: 'auto', bgcolor: 'background.paper', borderRight: '1px solid #DCE4EB' }}>
        <Button sx={{ justifyContent: 'flex-start' }} onClick={() => select(undefined)}
          aria-current={!selected ? 'page' : undefined}>Overview</Button>
        {routes.map((page) => <Button key={page.path} sx={{ justifyContent: 'flex-start', whiteSpace: 'nowrap' }}
          aria-current={active?.path === page.path ? 'page' : undefined}
          onClick={() => select(page.path)}>{page.label}</Button>)}
      </Stack>
      <Container component="main" maxWidth="lg" sx={{ py: { xs: 4, md: 6 }, minWidth: 0 }}>
        {exitError && <Alert severity="error" sx={{ mb: 2 }}>Could not end your session. Try signing out again.</Alert>}
        <Typography component="h1" variant="h4" fontWeight={750} mb={3}>
          {selected === 'profile' ? 'Your profile' : selected === 'notifications' ? 'Notifications' : active?.label ?? 'Overview'}
        </Typography>
        {selected === 'notifications' ? <Suspense fallback={<CircularProgress aria-label='Loading notifications' />}>
          <Notifications api={api} />
        </Suspense> : selected === 'profile' ? <Profile onReset={() => {
          dispatch(session.actions.signedOut());
          dispatch(api.util.resetApiState());
        }} /> : active?.workflow ? <Suspense fallback={<CircularProgress aria-label="Loading workflow" />}>
          {active.workflow === 'assistant' ? <Assistant api={api} roles={account.roles} />
            : active.workflow === 'payments' ? <Payments api={api} roles={account.roles} />
            : active.workflow === 'appeals' ? <Appeals api={api} roles={account.roles} />
            : active.workflow === 'eligibility' ? <EligibilityWork api={api} />
            : <Workflow key={active.workflow} api={api} kind={active.workflow} roles={account.roles} />}
        </Suspense> : active ? <><Records key={active.path} page={active} />{account.roles.includes('ADMIN') && (
          <Suspense fallback={<CircularProgress aria-label='Loading record actions' size={24} />}>
            <AdminActions key={active.path} path={active.path} send={writeRecord} />
          </Suspense>
        )}</> : (
          <Suspense fallback={<CircularProgress aria-label="Loading overview" />}><Overview api={api} /></Suspense>
        )}
      </Container>
    </Box>
  </>;
}

function App() {
  const dispatch = useDispatch();
  const account = useSelector((state) => state.session);
  const [refresh] = api.useRefreshMutation();
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    refresh().then((result) => {
      if (cancelled) return;
      if (result.data) dispatch(session.actions.signedIn(result.data));
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [dispatch, refresh]);
  if (loading) return <Box sx={{ display: 'grid', placeItems: 'center', minHeight: '100vh' }}>
    <CircularProgress aria-label="Loading CareClaim" />
  </Box>;
  return account ? <Workspace account={account} /> : <SignIn />;
}

createRoot(document.getElementById('root')).render(
  <Provider store={store}>
    <ThemeProvider theme={theme}><CssBaseline /><BrowserRouter><App /></BrowserRouter></ThemeProvider>
  </Provider>,
);
