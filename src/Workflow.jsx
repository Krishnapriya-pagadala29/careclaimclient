import React, { useState } from 'react';
import { Documents } from './SupportWork.jsx';
import {
  Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Divider, MenuItem, Stack, Step,
  StepLabel, Stepper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  TextField, Typography,
} from '@mui/material';

const codes = [
  ['CC-101', 'Outpatient evaluation'],
  ['CC-205', 'Diagnostic imaging'],
  ['CC-310', 'Rehabilitative therapy'],
];
const diagnoses = [
  ['DEMO-M25', 'Joint symptom'],
  ['DEMO-R51', 'Headache symptom'],
  ['DEMO-Z09', 'Follow-up encounter'],
];
const date = () => new Date().toLocaleDateString('en-CA');
const human = (value) => value?.replaceAll('_', ' ').toLowerCase().replace(/^./, (first) => first.toUpperCase());
const reference = (value) => value?.slice(0, 8).toUpperCase();
const usd = (value) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value ?? 0);

function Status({ value }) {
  const color = ['APPROVED', 'PAID', 'ELIGIBLE'].includes(value) ? 'success'
    : ['DENIED', 'CANCELLED', 'VALIDATION_FAILED'].includes(value) ? 'error'
      : ['UNDER_REVIEW', 'ADDITIONAL_INFORMATION_REQUIRED', 'PARTIALLY_APPROVED', 'PENDING_INFORMATION'].includes(value)
        ? 'warning' : 'default';
  return <Chip label={human(value)} color={color} size="small" variant="outlined" />;
}

function Choice({ label, options, ...props }) {
  return <TextField select label={label} required {...props}>
    {options.map(([value, title]) => <MenuItem key={value} value={value}>{title}</MenuItem>)}
  </TextField>;
}

function ServiceDate({ label = 'Service date', ...props }) {
  return <TextField required type="date" label={label} slotProps={{ inputLabel: { shrink: true } }} {...props} />;
}

function useWrite(api) {
  const [write, state] = api.useWriteRecordMutation();
  const [message, setMessage] = useState('');
  async function send(url, body, method = 'POST') {
    setMessage('');
    const result = await write({ url, method, body });
    if (result.error) setMessage(result.error.data?.detail || result.error.data?.message || 'The request could not be saved. Check the details and try again.');
    return result.data;
  }
  return { send, busy: state.isLoading, message };
}

function Providers({ organizations, value, onChange }) {
  return <Choice name="providerId" label="Organization" value={value} onChange={onChange}
    options={organizations.map((org) => [org.id, org.organization])} />;
}

function TableView({ columns, rows, onOpen }) {
  if (!rows.length) return <Alert severity="info">No records match this view.</Alert>;
  return <TableContainer component={Card} variant="outlined"><Table size="small">
    <TableHead sx={{ bgcolor: '#EAF0F5' }}><TableRow>
      {columns.map(([label]) => <TableCell key={label} scope="col"><strong>{label}</strong></TableCell>)}
      {onOpen && <TableCell scope="col"><strong>Details</strong></TableCell>}
    </TableRow></TableHead>
    <TableBody>{rows.map((row) => <TableRow hover key={row.id}>
      {columns.map(([label, render]) => <TableCell key={label}>{render(row)}</TableCell>)}
      {onOpen && <TableCell><Button size="small" onClick={() => onOpen(row.id)}>Open</Button></TableCell>}
    </TableRow>)}</TableBody>
  </Table></TableContainer>;
}

function Timeline({ events }) {
  return <Stack spacing={1.5}>
    <Typography component="h2" variant="h6">Activity timeline</Typography>
    {events.map((event, index) => <Stack key={index} direction="row" spacing={2} alignItems="flex-start">
      <Status value={event.status} />
      <Box>
        <Typography variant="body2">{new Date(event.changedAt).toLocaleString()}</Typography>
        {event.reasonCode && <Typography variant="body2" color="text.secondary">{human(event.reasonCode)}</Typography>}
        {event.note && <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{event.note}</Typography>}
      </Box>
    </Stack>)}
  </Stack>;
}

export function EligibilityWork({ api }) {
  const organizations = api.useRecordsQuery('api/providers/mine');
  const [provider, selectProvider] = useState('');
  const [result, setResult] = useState(null);
  const history = api.useRecordsQuery('api/eligibility?providerId=' + provider, { skip: !provider });
  const { send, busy, message } = useWrite(api);
  async function verify(event) {
    event.preventDefault();
    setResult(null);
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const verified = await send('api/eligibility', fields);
    if (verified) setResult(verified);
  }
  return <Stack spacing={3}>
    <Card variant="outlined"><CardContent>
      <Stack component="form" onSubmit={verify} spacing={2} sx={{ maxWidth: 560 }}>
        <Typography variant="h6" component="h2">Check service coverage</Typography>
        <Providers organizations={organizations.data ?? []} value={provider} onChange={(event) => selectProvider(event.target.value)} />
        <TextField required name="memberNumber" label="Member ID" />
        <Choice name="procedureCode" label="Procedure" options={codes} defaultValue="" />
        <ServiceDate name="serviceDate" defaultValue={date()} />
        <Button variant="contained" type="submit" disabled={busy || !provider}>Verify eligibility</Button>
      </Stack>
    </CardContent></Card>
    {message && <Alert severity="error">{message}</Alert>}
    {result && <Alert severity={result.eligible ? 'success' : 'warning'}>
      <strong>{human(result.reason)}</strong> · Verification {reference(result.id)}
      {result.terms && <Box sx={{ mt: 1 }}>{result.terms.planName} · Deductible remaining {usd(result.terms.deductibleRemaining)}
        {result.terms.copayment !== null && <> · Copay {usd(result.terms.copayment)}</>}
        {result.terms.authorizationRequired && <> · Prior authorization required</>}
      </Box>}
    </Alert>}
    {provider && <>
      <Typography variant="h6" component="h2">Verification history</Typography>
      {history.isError && <Alert severity="error">Could not load verification history.</Alert>}
      <TableView rows={history.currentData ?? []} columns={[
        ['Reference', (row) => reference(row.id)], ['Member', (row) => row.memberNumber],
        ['Service', (row) => row.procedureCode], ['Date', (row) => row.serviceDate],
        ['Result', (row) => human(row.reason)],
      ]} />
    </>}
  </Stack>;
}

function AuthorizationDraft({ organizations, submit, busy }) {
  return <Card variant="outlined"><CardContent>
    <Stack component="form" spacing={2} onSubmit={(event) => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(event.currentTarget));
      submit({ ...values, requestedUnits: Number(values.requestedUnits) });
    }}>
      <Typography variant="h6" component="h2">New prior authorization</Typography>
      <Providers organizations={organizations} defaultValue="" />
      <TextField required name="memberNumber" label="Member ID" />
      <Choice name="procedureCode" label="Procedure" options={codes} defaultValue="" />
      <Choice name="diagnosisCode" label="Diagnosis" options={diagnoses} defaultValue="" />
      <TextField required multiline minRows={3} name="justification" label="Clinical justification" />
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        <ServiceDate name="startsOn" label="Requested start" defaultValue={date()} />
        <ServiceDate name="endsOn" label="Requested end" defaultValue={date()} />
        <TextField required type="number" name="requestedUnits" label="Requested units" defaultValue={1}
          slotProps={{ htmlInput: { min: 1, max: 10000 } }} />
      </Stack>
      <Choice name="priority" label="Priority" options={['ROUTINE', 'URGENT'].map((value) => [value, human(value)])} defaultValue="ROUTINE" />
      <Button variant="contained" type="submit" disabled={busy} sx={{ alignSelf: 'flex-start' }}>Save draft</Button>
    </Stack>
  </CardContent></Card>;
}

function AuthorizationDetail({ data, roles, send, busy }) {
  const { authorization: row, history } = data;
  const root = 'api/authorizations/' + row.id + '/';
  const provider = roles.includes('PROVIDER');
  const reviewer = roles.includes('MEDICAL_REVIEWER');
  return <Stack spacing={3}>
    <Card variant="outlined"><CardContent><Stack spacing={2}>
      <Stack direction="row" spacing={2} alignItems="center">
        <Typography variant="h6" component="h2">Authorization {reference(row.id)}</Typography><Status value={row.status} />
      </Stack>
      <Typography>{row.memberNumber} · {row.procedureCode} · {row.diagnosisCode}</Typography>
      <Typography color="text.secondary">{row.startsOn} to {row.endsOn} · {row.requestedUnits} requested · {row.approvedUnits} approved · {row.consumedUnits} used</Typography>
      <Typography sx={{ overflowWrap: 'anywhere' }}>{row.justification}</Typography>
      <TextField label="Authorization reference" value={row.id} slotProps={{ input: { readOnly: true } }} size="small" />
      {provider && row.status === 'DRAFT' && <Button variant="contained" onClick={() => send(root + 'submit')} disabled={busy}>Submit authorization</Button>}
      {reviewer && row.status === 'SUBMITTED' && <Button variant="contained" disabled={busy}
        onClick={() => send(root + 'review', { status: 'UNDER_REVIEW' })}>Start review</Button>}
      {reviewer && row.status === 'UNDER_REVIEW' && <Stack component="form" spacing={2} onSubmit={(event) => {
        event.preventDefault();
        const values = Object.fromEntries(new FormData(event.currentTarget));
        send(root + 'review', { ...values, approvedUnits: Number(values.approvedUnits) });
      }}>
        <Choice label="Decision" name="status" options={['APPROVED', 'PARTIALLY_APPROVED', 'DENIED', 'ADDITIONAL_INFORMATION_REQUIRED']
          .map((value) => [value, human(value)])} defaultValue="" />
        <TextField type="number" label="Approved units" name="approvedUnits" defaultValue={row.requestedUnits}
          slotProps={{ htmlInput: { min: 0, max: row.requestedUnits } }} />
        <TextField label="Reason code" name="reasonCode" />
        <TextField label="Review note" name="note" multiline minRows={2} />
        <Button type="submit" variant="contained" disabled={busy}>Record review</Button>
      </Stack>}
      {provider && row.status === 'ADDITIONAL_INFORMATION_REQUIRED' && <NoteAction
        label="Send information" busy={busy} submit={(note) => send(root + 'respond', { note })} />}
      {provider && ['DRAFT', 'SUBMITTED', 'ADDITIONAL_INFORMATION_REQUIRED'].includes(row.status) &&
        <Button disabled={busy} color="error" onClick={() => send(root + 'cancel')}>Cancel request</Button>}
    </Stack></CardContent></Card>
    <Timeline events={history} />
  </Stack>;
}

const newLine = () => ({ key: crypto.randomUUID(), procedureCode: '', diagnosisCode: '', serviceDate: date(), units: 1, billed: '', authorizationId: '' });

function ClaimDraft({ organizations, submit, busy, existing }) {
  const [step, setStep] = useState(0);
  const [header, setHeader] = useState(() => ({
    providerId: existing?.claim.providerId ?? '', memberNumber: existing?.claim.memberNumber ?? '',
    claimType: existing?.claim.claimType ?? 'PROFESSIONAL',
  }));
  const [lines, setLines] = useState(() => existing
    ? existing.lines.map((line) => ({ ...line, key: crypto.randomUUID(), authorizationId: line.authorizationId ?? '' }))
    : [newLine()]);
  const update = (key, attribute, value) => setLines((items) => items.map((line) => line.key === key ? { ...line, [attribute]: value } : line));
  return <Card variant="outlined"><CardContent>
    <Stack component="form" spacing={3} onSubmit={(event) => {
      event.preventDefault();
      if (step < 2) { setStep(step + 1); return; }
      submit({ ...header, lines: lines.map(({ procedureCode, diagnosisCode, serviceDate, billed, units, authorizationId }) => ({
        procedureCode, diagnosisCode, serviceDate, billed: Number(billed), units: Number(units), authorizationId: authorizationId || null,
      })) });
    }}>
      <Typography variant="h6" component="h2">{existing ? 'Correct claim draft' : 'New claim'}</Typography>
      <Stepper activeStep={step} alternativeLabel>
        {['Claim information', 'Service lines', 'Review'].map((label) => <Step key={label}><StepLabel>{label}</StepLabel></Step>)}
      </Stepper>
      {step === 0 && <Stack spacing={2}>
        <Providers organizations={organizations} value={header.providerId} onChange={(event) => setHeader({ ...header, providerId: event.target.value })} />
        <TextField required label="Member ID" value={header.memberNumber} onChange={(event) => setHeader({ ...header, memberNumber: event.target.value })} />
        <Choice label="Claim type" value={header.claimType} onChange={(event) => setHeader({ ...header, claimType: event.target.value })}
          options={['PROFESSIONAL', 'INSTITUTIONAL', 'PHARMACY'].map((value) => [value, human(value)])} />
      </Stack>}
      {step === 1 && <Stack spacing={2}>
        {lines.map((line, index) => <Card variant="outlined" key={line.key}><CardContent><Stack spacing={2}>
          <Typography fontWeight={650}>Service line {index + 1}</Typography>
          <Choice label="Procedure" options={codes} value={line.procedureCode} onChange={(event) => update(line.key, 'procedureCode', event.target.value)} />
          <Choice label="Diagnosis" options={diagnoses} value={line.diagnosisCode} onChange={(event) => update(line.key, 'diagnosisCode', event.target.value)} />
          <ServiceDate value={line.serviceDate} onChange={(event) => update(line.key, 'serviceDate', event.target.value)} />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField required type="number" label="Units" value={line.units} onChange={(event) => update(line.key, 'units', event.target.value)}
              slotProps={{ htmlInput: { min: 1, max: 10000 } }} />
            <TextField required type="number" label="Billed amount" value={line.billed} onChange={(event) => update(line.key, 'billed', event.target.value)}
              slotProps={{ htmlInput: { min: '0.01', step: '0.01' } }} />
          </Stack>
          <TextField label="Authorization reference" value={line.authorizationId} onChange={(event) => update(line.key, 'authorizationId', event.target.value)} />
          {lines.length > 1 && <Button color="error" onClick={() => setLines(lines.filter((other) => other.key !== line.key))}>Remove line</Button>}
        </Stack></CardContent></Card>)}
        <Button disabled={lines.length >= 50} onClick={() => setLines([...lines, newLine()])}>Add service line</Button>
      </Stack>}
      {step === 2 && <Alert severity="info">{header.memberNumber} · {lines.length} service lines · {usd(lines.reduce((total, line) => total + Number(line.billed), 0))} billed</Alert>}
      <Stack direction="row" spacing={1}>
        {step > 0 && <Button onClick={() => setStep(step - 1)}>Back</Button>}
        <Button variant="contained" type="submit" disabled={busy}>{step === 2 ? 'Save draft' : 'Continue'}</Button>
      </Stack>
    </Stack>
  </CardContent></Card>;
}

function NoteAction({ label, busy, submit }) {
  return <Stack component="form" spacing={2} onSubmit={(event) => {
    event.preventDefault();
    submit(new FormData(event.currentTarget).get('note'));
  }}>
    <TextField label="Note" name="note" required multiline minRows={2} />
    <Button type="submit" variant="outlined" disabled={busy}>{label}</Button>
  </Stack>;
}

function ClaimDetail({ data, roles, send, busy }) {
  const { claim: row, lines, history, adjudication } = data;
  const root = 'api/claims/' + row.id + '/';
  const analyst = roles.includes('CLAIMS_ANALYST');
  const provider = roles.includes('PROVIDER');
  return <Stack spacing={3}>
    <Card variant="outlined"><CardContent><Stack spacing={2}>
      <Stack direction="row" spacing={2} alignItems="center">
        <Typography variant="h6" component="h2">Claim {reference(row.id)}</Typography><Status value={row.status} />
      </Stack>
      <Typography>{row.memberNumber} · {human(row.claimType)} · {usd(row.billed)} billed</Typography>
      <TableView rows={lines.map((line) => ({ ...line, id: line.lineNumber }))} columns={[
        ['Line', (line) => line.lineNumber], ['Procedure', (line) => line.procedureCode], ['Diagnosis', (line) => line.diagnosisCode],
        ['Service date', (line) => line.serviceDate], ['Units', (line) => line.units], ['Billed', (line) => usd(line.billed)],
      ]} />
      {adjudication && <>
        <Divider />
        <Typography component="h3" variant="h6">Financial decision · {human(adjudication.outcome)}</Typography>
        <Typography>Allowed {usd(adjudication.allowed)} · Patient responsibility {usd(adjudication.patientResponsibility)}
          {' · '}Insurance payable {usd(adjudication.insurancePayable)} · Denied {usd(adjudication.denied)}</Typography>
        <TableView rows={adjudication.lines.map((line) => ({ ...line, id: line.lineNumber }))} columns={[
          ['Line', (line) => line.lineNumber], ['Reason', (line) => human(line.amounts.reason)],
          ['Deductible', (line) => usd(line.amounts.deductible)], ['Copay', (line) => usd(line.amounts.copayment)],
          ['Coinsurance', (line) => usd(line.amounts.coinsurance)], ['Payable', (line) => usd(line.amounts.insurancePayable)],
        ]} />
      </>}
      <Stack direction="row" flexWrap="wrap" gap={1}>
        {provider && row.status === 'DRAFT' && <Button variant="contained" disabled={busy} onClick={() => send(root + 'submit')}>Submit claim</Button>}
        {provider && ['DRAFT', 'SUBMITTED', 'VALIDATION_FAILED'].includes(row.status)
          && <Button color="error" disabled={busy} onClick={() => send(root + 'cancel')}>Cancel claim</Button>}
        {analyst && row.status === 'SUBMITTED' && <Button variant="contained" disabled={busy} onClick={() => send(root + 'review')}>Start review</Button>}
        {analyst && ['UNDER_REVIEW', 'ADJUDICATED'].includes(row.status)
          && <Button variant="outlined" disabled={busy} onClick={() => send(root + 'adjudicate')}>Calculate adjudication</Button>}
        {analyst && row.status === 'ADJUDICATED' && <Button variant="contained" disabled={busy}
          onClick={() => send(root + 'finalize')}>Finalize decision</Button>}
      </Stack>
      {analyst && ['UNDER_REVIEW', 'ADJUDICATED'].includes(row.status) && <NoteAction label="Request information" busy={busy}
        submit={(note) => send(root + 'request-information', { note })} />}
      {provider && row.status === 'PENDING_INFORMATION' && <NoteAction label="Send information" busy={busy}
        submit={(note) => send(root + 'respond', { note })} />}
    </Stack></CardContent></Card>
    <Timeline events={history} />
  </Stack>;
}

export function Workflow({ api, kind, roles }) {
  const claim = kind === 'claims';
  const provider = roles.includes('PROVIDER');
  const root = 'api/' + kind;
  const [selected, setSelected] = useState(null);
  const [newRequest, setNewRequest] = useState(false);
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [criteria, setCriteria] = useState({});
  const [offset, setOffset] = useState(0);
  const orgs = api.useRecordsQuery('api/providers/mine', { skip: !provider });
  const filterParams = new URLSearchParams(Object.entries({ ...criteria, status }).filter(([, value]) => value));
  const listParams = new URLSearchParams(filterParams);
  listParams.set('offset', offset);
  const list = api.useRecordsQuery(root + '?' + listParams);
  const detail = api.useRecordsQuery(root + '/' + selected, { skip: !selected });
  const write = useWrite(api);
  const [download, exportState] = api.useLazyExportQuery();
  const rows = list.currentData ?? [];
  const filters = claim ? ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'ADJUDICATED', 'APPROVED', 'PARTIALLY_APPROVED', 'DENIED', 'PAID']
    : ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'ADDITIONAL_INFORMATION_REQUIRED', 'APPROVED', 'PARTIALLY_APPROVED', 'DENIED'];
  async function create(input) {
    const result = await write.send(root, input);
    if (result) { setNewRequest(false); setSelected(result.id); }
  }
  const Draft = claim ? ClaimDraft : AuthorizationDraft;
  async function exportClaims() {
    const result = await download('api/claims/export?' + filterParams);
    if (!result.data) return;
    const url = URL.createObjectURL(new Blob([result.data], { type: 'text/csv' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'claims.csv';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <Stack spacing={3}>
    {write.message && <Alert severity="error">{write.message}</Alert>}
    {exportState.isError && <Alert severity="error">Could not export claims.</Alert>}
    {selected ? <>
      <Stack direction="row" gap={2}>
        <Button onClick={() => { setEditing(false); setSelected(null); }}>Back to {kind}</Button>
        {claim && provider && ['DRAFT', 'VALIDATION_FAILED'].includes(detail.currentData?.claim.status)
          && <Button onClick={() => setEditing(!editing)}>{editing ? 'Close editor' : 'Edit claim'}</Button>}
      </Stack>
      {editing && detail.currentData && <ClaimDraft existing={detail.currentData} organizations={orgs.data ?? []}
        busy={write.busy} submit={async (input) => {
          const updated = await write.send(root + '/' + selected + '?version=' + detail.currentData.claim.version, input, 'PUT');
          if (updated) setEditing(false);
        }} />}
      {detail.isError && <Alert severity="error">Could not load the selected record.</Alert>}
      {detail.isFetching && !detail.currentData && <CircularProgress aria-label="Loading details" />}
      {!editing && detail.currentData && (claim
        ? <ClaimDetail data={detail.currentData} roles={roles} {...write} />
        : <AuthorizationDetail data={detail.currentData} roles={roles} {...write} />)}
      {!editing && detail.currentData && !roles.includes('PAYMENT_ANALYST') && <Documents api={api}
        kind={claim ? 'CLAIM' : 'AUTHORIZATION'} resourceId={selected} canUpload={provider} />}
    </> : <>
      <Stack direction="row" justifyContent="space-between" gap={2} flexWrap="wrap">
        <TextField select label="Status" value={status} onChange={(event) => { setStatus(event.target.value); setOffset(0); }} sx={{ minWidth: 190 }}>
          <MenuItem value="">All statuses</MenuItem>
          {filters.map((value) => <MenuItem key={value} value={value}>{human(value)}</MenuItem>)}
        </TextField>
        <Button variant="outlined" onClick={() => setShowFilters(!showFilters)}>
          {showFilters ? 'Hide filters' : 'More filters'}
        </Button>
        {claim && <Button variant="outlined" disabled={exportState.isFetching} onClick={exportClaims}>Export CSV</Button>}
        {provider && <Button variant="contained" onClick={() => setNewRequest(!newRequest)}>
          {newRequest ? 'Close draft form' : claim ? 'New claim' : 'New authorization'}
        </Button>}
      </Stack>
      {showFilters && <Card variant="outlined"><CardContent>
        <Stack component="form" spacing={2} key={JSON.stringify(criteria)} onSubmit={(event) => {
          event.preventDefault();
          setCriteria(Object.fromEntries(new FormData(event.currentTarget)));
          setOffset(0);
        }}>
          <TextField name="q" label={claim ? 'Claim reference or member ID' : 'Authorization reference, member ID or procedure'}
            size="small" defaultValue={criteria.q ?? ''} />
          <Stack direction={{ xs: 'column', sm: 'row' }} gap={2}>
            <TextField name="from" type="date" label="From date" size="small" defaultValue={criteria.from ?? ''}
              slotProps={{ inputLabel: { shrink: true } }} />
            <TextField name="to" type="date" label="Through date" size="small" defaultValue={criteria.to ?? ''}
              slotProps={{ inputLabel: { shrink: true } }} />
            {provider && <TextField name="providerId" label="Organization" size="small" select defaultValue={criteria.providerId ?? ''}>
              <MenuItem value="">All organizations</MenuItem>
              {(orgs.data ?? []).map((org) => <MenuItem value={org.id} key={org.id}>{org.organization}</MenuItem>)}
            </TextField>}
            {claim && <TextField name="sort" label="Sort by" size="small" select defaultValue={criteria.sort ?? 'NEWEST'}>
              <MenuItem value="NEWEST">Newest</MenuItem><MenuItem value="OLDEST">Oldest</MenuItem>
              <MenuItem value="HIGHEST_BILLED">Highest billed amount</MenuItem>
            </TextField>}
          </Stack>
          <Stack direction="row" gap={1}>
            <Button type="submit" variant="contained">Apply filters</Button>
            <Button onClick={() => { setCriteria({}); setStatus(''); setOffset(0); }}>Clear filters</Button>
          </Stack>
        </Stack>
      </CardContent></Card>}
      {newRequest && <Draft organizations={orgs.data ?? []} submit={create} busy={write.busy} />}
      {list.isError && <Alert severity="error">Could not load the work queue.</Alert>}
      {list.isFetching && !list.currentData ? <CircularProgress aria-label="Loading records" /> :
        <TableView rows={rows} onOpen={setSelected} columns={[
          ['Reference', (row) => reference(row.id)], ['Member', (row) => row.memberNumber],
          [claim ? 'Type' : 'Procedure', (row) => claim ? human(row.claimType) : row.procedureCode],
          [claim ? 'Billed' : 'Priority', (row) => claim ? usd(row.billed) : human(row.priority)],
          ['Status', (row) => <Status value={row.status} />],
        ]} />}
      {(offset > 0 || rows.length === 50) && <Stack direction="row" spacing={1}>
        <Button disabled={!offset} onClick={() => setOffset(offset - 50)}>Previous page</Button>
        <Button disabled={rows.length < 50} onClick={() => setOffset(offset + 50)}>Next page</Button>
      </Stack>}
    </>}
  </Stack>;
}
