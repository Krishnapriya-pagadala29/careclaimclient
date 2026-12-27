import React, { useState } from 'react';
import {
  Alert, Box, Button, Card, CardContent, Chip, CircularProgress, FormControlLabel, MenuItem, Stack, Switch,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';

const human = (value) => value?.replaceAll('_', ' ').toLowerCase().replace(/^./, (first) => first.toUpperCase());
const usd = (value) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value ?? 0);
const short = (value) => value?.slice(0, 8).toUpperCase();

function useWrite(api) {
  const [write, state] = api.useWriteRecordMutation();
  async function send(url, body, method = 'POST') {
    return (await write({ url, method, body })).data;
  }
  const error = state.error?.data?.detail ?? (state.isError ? 'Could not complete the action. Check the record and try again.' : '');
  return { send, error, busy: state.isLoading };
}

export function Documents({ api, kind, resourceId, canUpload }) {
  const [file, setFile] = useState(null);
  const [category, setCategory] = useState('CLINICAL');
  const [download, downloadState] = api.useDownloadMutation();
  const list = api.useRecordsQuery('api/documents?kind=' + kind + '&resourceId=' + resourceId);
  const write = useWrite(api);
  async function upload(event) {
    event.preventDefault();
    if (!file) return;
    const form = event.currentTarget;
    const body = new FormData();
    body.append('kind', kind);
    body.append('resourceId', resourceId);
    body.append('category', category);
    body.append('file', file);
    if (await write.send('api/documents', body)) {
      form.reset();
      setFile(null);
    }
  }
  async function get(document) {
    const result = await download('api/documents/' + document.id + '/download');
    if (result.data) {
      const link = window.document.createElement('a');
      link.href = result.data;
      link.download = document.fileName;
      link.click();
      setTimeout(() => URL.revokeObjectURL(result.data), 1000);
    }
  }
  return <Card variant="outlined"><CardContent><Stack spacing={2}>
    <Typography component="h2" variant="h6">Supporting documents</Typography>
    {list.isError && <Alert severity="error">Could not load documents.</Alert>}
    {downloadState.isError && <Alert severity="error">Could not download the document.</Alert>}
    {write.error && <Alert severity="error">{write.error}</Alert>}
    {list.currentData?.length === 0 && <Typography color="text.secondary">No supporting documents.</Typography>}
    {list.currentData?.map((document) => <Stack key={document.id} direction="row" gap={2} justifyContent="space-between" alignItems="center">
      <Box sx={{ overflowWrap: 'anywhere' }}>
        <Typography fontWeight={650}>{document.fileName}</Typography>
        <Typography variant="body2" color="text.secondary">{human(document.category)} · {Math.ceil(document.sizeBytes / 1024)} KB</Typography>
      </Box>
      <Button disabled={downloadState.isLoading} onClick={() => get(document)}>Download</Button>
    </Stack>)}
    {canUpload && <Stack component="form" onSubmit={upload} spacing={2} sx={{ maxWidth: 440 }}>
      <TextField select label="Document category" value={category} onChange={(event) => setCategory(event.target.value)}>
        {['CLINICAL', 'BILLING', 'CORRESPONDENCE', 'OTHER'].map((value) => <MenuItem key={value} value={value}>{human(value)}</MenuItem>)}
      </TextField>
      <Button component="label" variant="outlined">
        {file?.name ?? 'Choose PDF, PNG or JPEG'}
        <input type="file" accept=".pdf,.png,.jpg,.jpeg" hidden onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
      </Button>
      <Button type="submit" variant="contained" disabled={!file || write.busy}>Upload document</Button>
    </Stack>}
  </Stack></CardContent></Card>;
}

function Eob({ data }) {
  return <Card variant="outlined"><CardContent><Stack spacing={1}>
    <Typography variant="h6" component="h2">Explanation of benefits</Typography>
    <Typography>{data.memberNumber} · Claim {short(data.id)} · {human(data.outcome)}</Typography>
    <Typography color="text.secondary">Billed {usd(data.billed)} · Allowed {usd(data.allowed)} · Denied {usd(data.denied)}</Typography>
    <Typography>Patient responsibility {usd(data.patientResponsibility)} · Insurance payable {usd(data.insurancePayable)}</Typography>
    {data.paymentId && <Typography>Simulated payment {data.paymentId} · {new Date(data.processedAt).toLocaleString()}</Typography>}
  </Stack></CardContent></Card>;
}

export function Payments({ api, roles }) {
  const canProcess = roles.includes('PAYMENT_ANALYST');
  const staff = canProcess || roles.includes('ADMIN');
  const [history, setHistory] = useState(!staff);
  const [selected, select] = useState(null);
  const list = api.useRecordsQuery('api/payments?history=' + history);
  const record = api.useRecordsQuery('api/payments/' + selected + '/eob', { skip: !selected });
  const write = useWrite(api);
  async function process(id) {
    const result = await write.send('api/payments/' + id + '/process');
    if (result) { setHistory(true); select(id); }
  }
  return <Stack spacing={3}>
    {staff && <Stack direction="row" spacing={1}>
      <Button variant={!history ? 'contained' : 'outlined'} onClick={() => setHistory(false)}>Payment queue</Button>
      <Button variant={history ? 'contained' : 'outlined'} onClick={() => setHistory(true)}>Payment history</Button>
    </Stack>}
    {write.error && <Alert severity="error">{write.error}</Alert>}
    {list.isError && <Alert severity="error">Could not load payments.</Alert>}
    {list.isFetching && !list.currentData && <CircularProgress aria-label="Loading payments" />}
    {list.currentData?.length === 0 && <Alert severity="info">No payments in this view.</Alert>}
    {!!list.currentData?.length && <TableContainer component={Card} variant="outlined">
      <Table aria-label="Simulated payments">
        <TableHead sx={{ bgcolor: '#EAF0F5' }}><TableRow>
          {['Claim', 'Member', 'Insurer payment', 'Status', 'Actions'].map((label) => <TableCell key={label} scope="col"><strong>{label}</strong></TableCell>)}
        </TableRow></TableHead>
        <TableBody>{list.currentData.map((row) => <TableRow hover key={row.id}>
          <TableCell>{short(row.id)}</TableCell><TableCell>{row.memberNumber}</TableCell>
          <TableCell>{usd(row.insurancePayable)}</TableCell><TableCell>{human(row.status)}</TableCell>
          <TableCell><Stack direction="row" gap={1} flexWrap="wrap">
            <Button onClick={() => select(row.id)}>View benefits</Button>
            {canProcess && !row.paymentId && <Button variant="contained" disabled={write.busy}
              onClick={() => process(row.id)}>Process simulated payment</Button>}
          </Stack></TableCell>
        </TableRow>)}</TableBody>
      </Table>
    </TableContainer>}
    {record.currentData && <Eob data={record.currentData} />}
  </Stack>;
}

export function Appeals({ api, roles }) {
  const [selected, select] = useState(null);
  const [creating, setCreating] = useState(false);
  const [claimChoice, setClaimChoice] = useState('');
  const write = useWrite(api);
  const canFile = roles.some((role) => role === 'MEMBER' || role === 'PROVIDER');
  const analyst = roles.includes('CLAIMS_ANALYST');
  const appeals = api.useRecordsQuery('api/appeals');
  const claims = api.useRecordsQuery('api/claims', { skip: !canFile || !creating });
  const detail = api.useRecordsQuery('api/appeals/' + selected, { skip: !selected });
  const current = detail.currentData?.appeal;
  const root = 'api/appeals/' + selected;
  async function create(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const result = await write.send('api/appeals', { claimId: claimChoice, reason: form.get('reason') });
    if (result) { select(result.id); setCreating(false); }
  }
  return <Stack spacing={3}>
    {write.error && <Alert severity="error">{write.error}</Alert>}
    {canFile && <Button variant="contained" onClick={() => setCreating(!creating)} sx={{ alignSelf: 'flex-start' }}>
      {creating ? 'Close form' : 'Start appeal'}
    </Button>}
    {creating && <Card variant="outlined"><CardContent>
      <Stack component="form" spacing={2} onSubmit={create}>
        <TextField select required label="Claim to appeal" value={claimChoice} onChange={(event) => setClaimChoice(event.target.value)}>
          {(claims.currentData ?? []).filter((row) => ['DENIED', 'PARTIALLY_APPROVED', 'PAID', 'APPEALED'].includes(row.status))
            .map((row) => <MenuItem key={row.id} value={row.id}>{short(row.id)} · {row.memberNumber} · {human(row.status)}</MenuItem>)}
        </TextField>
        <TextField name="reason" required label="Appeal reason" multiline minRows={3} />
        <Button type="submit" variant="contained" disabled={write.busy}>Save appeal draft</Button>
      </Stack>
    </CardContent></Card>}
    {appeals.isError && <Alert severity="error">Could not load appeals.</Alert>}
    {(appeals.currentData ?? []).map((row) => <Card variant="outlined" key={row.id}><CardContent>
      <Stack direction="row" justifyContent="space-between" alignItems="center" gap={2}>
        <Box><Typography fontWeight={700}>Appeal {short(row.id)}</Typography>
          <Typography variant="body2" color="text.secondary">Claim {short(row.claimId)}</Typography></Box>
        <Chip label={human(row.status)} size="small" />
        <Button onClick={() => select(row.id)}>Open</Button>
      </Stack>
    </CardContent></Card>)}
    {appeals.currentData?.length === 0 && <Alert severity="info">No appeals available.</Alert>}
    {current && <>
      <Card variant="outlined"><CardContent><Stack spacing={2}>
        <Typography variant="h6" component="h2">Appeal {short(current.id)}</Typography>
        <Typography>{current.reason}</Typography>
        {current.outcomeNote && <Typography>{current.outcomeNote}</Typography>}
        {current.correctedClaimId && <Typography>Re-adjudication claim {short(current.correctedClaimId)}</Typography>}
        {canFile && current.status === 'DRAFT' && <Button variant="contained" disabled={write.busy}
          onClick={() => write.send(root + '/submit')}>Submit appeal</Button>}
        {analyst && current.status === 'SUBMITTED' && <Button variant="contained" disabled={write.busy}
          onClick={() => write.send(root + '/review')}>Begin appeal review</Button>}
        {analyst && current.status === 'UNDER_REVIEW' && <Stack component="form" spacing={2} onSubmit={(event) => {
          event.preventDefault();
          write.send(root + '/decision', Object.fromEntries(new FormData(event.currentTarget)));
        }}>
          <TextField select required label="Decision" name="outcome" defaultValue="">
            <MenuItem value="APPROVED">Approve</MenuItem><MenuItem value="REJECTED">Reject</MenuItem>
          </TextField>
          <TextField required label="Decision note" name="note" multiline minRows={2} />
          <Button type="submit" variant="contained" disabled={write.busy}>Record decision</Button>
        </Stack>}
        <Typography component="h3" fontWeight={650}>Activity timeline</Typography>
        {detail.currentData.history.map((item, index) => <Typography key={index} variant="body2">
          {human(item.status)} · {new Date(item.changedAt).toLocaleString()} {item.note ?? ''}
        </Typography>)}
      </Stack></CardContent></Card>
      <Documents api={api} kind="APPEAL" resourceId={current.id} canUpload={canFile && current.status === 'DRAFT'} />
    </>}
  </Stack>;
}

export function Notifications({ api }) {
  const inbox = api.useRecordsQuery('api/notifications');
  const preferences = api.useRecordsQuery('api/notifications/preferences');
  const write = useWrite(api);
  return <Stack spacing={3}>
    {inbox.isError && <Alert severity="error">Could not load notifications.</Alert>}
    {write.error && <Alert severity="error">{write.error}</Alert>}
    <Card variant="outlined"><CardContent><Stack spacing={2}>
      <Typography component="h2" variant="h6">Inbox</Typography>
      {inbox.currentData?.messages.length === 0 && <Typography color="text.secondary">Your inbox is empty.</Typography>}
      {inbox.currentData?.messages.map((item) => <Stack key={item.id} direction="row" justifyContent="space-between" alignItems="center" gap={2}>
        <Box><Typography fontWeight={item.readAt ? 400 : 700}>{item.message}</Typography>
          <Typography color="text.secondary" variant="body2">{new Date(item.createdAt).toLocaleString()}</Typography></Box>
        {!item.readAt && <Button size="small" onClick={() => write.send('api/notifications/' + item.id + '/read', undefined, 'PUT')}>Mark read</Button>}
      </Stack>)}
    </Stack></CardContent></Card>
    <Card variant="outlined"><CardContent><Stack>
      <Typography component="h2" variant="h6">Preferences</Typography>
      {preferences.currentData?.map((item) => <FormControlLabel key={item.category}
        label={human(item.category)} control={<Switch checked={item.enabled} disabled={write.busy} onChange={(_event, enabled) =>
          write.send('api/notifications/preferences/' + item.category, { enabled }, 'PUT')} />} />)}
    </Stack></CardContent></Card>
  </Stack>;
}
