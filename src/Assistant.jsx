import React, { useState } from 'react';
import {
  Alert, Box, Button, Card, CardContent, Checkbox, CircularProgress, FormControlLabel, MenuItem,
  Stack, TextField, Typography,
} from '@mui/material';

const modes = [
  ['SUMMARIZE', 'Summarize document text'],
  ['EXTRACT', 'Extract structured information'],
  ['POLICY_QUESTION', 'Ask about a policy'],
  ['CLAIM_REVIEW', 'Review synthetic claim evidence'],
  ['INCONSISTENCIES', 'Look for inconsistencies'],
  ['REPORT', 'Explain reporting data'],
];

export default function Assistant({ api, roles }) {
  const status = api.useRecordsQuery('api/assistant');
  const [mode, selectMode] = useState(modes[0][0]);
  const [confirmed, setConfirmed] = useState(false);
  const policyEnabled = status.currentData?.enabled && mode === 'POLICY_QUESTION';
  const policies = api.useRecordsQuery('api/policies', { skip: !policyEnabled });
  const [write, response] = api.useWriteRecordMutation();
  async function submit(event) {
    event.preventDefault();
    const input = Object.fromEntries(new FormData(event.currentTarget));
    await write({ url: 'api/assistant', method: 'POST', body: {
      mode, question: input.question, sourceText: input.sourceText || null,
      policyId: input.policyId || null, syntheticOnly: confirmed,
    } });
  }
  if (status.isFetching) return <CircularProgress aria-label="Checking assistant availability" />;
  if (status.isError) return <Alert severity="error">Could not check assistant availability.</Alert>;
  if (!status.currentData?.enabled) return <Alert severity="info">The optional assistant is disabled on this environment.</Alert>;
  return <Stack spacing={3}>
    <Card variant="outlined"><CardContent>
      <Stack component="form" onSubmit={submit} spacing={2}>
        <TextField select label="Task" value={mode} onChange={(event) => { selectMode(event.target.value); response.reset(); }}>
          {modes.filter(([value]) => value !== 'REPORT' || roles.includes('ADMIN'))
            .map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
        </TextField>
        {mode === 'POLICY_QUESTION' && <TextField select required label="Policy revision" name="policyId" defaultValue="">
          {(policies.currentData ?? []).map((policy) => <MenuItem key={policy.id} value={policy.id}>
            {policy.name} · revision {policy.revision}
          </MenuItem>)}
        </TextField>}
        <TextField required label="Question or instructions" name="question" slotProps={{ htmlInput: { maxLength: 800 } }} />
        {mode !== 'REPORT' && <TextField label="Synthetic source text" name="sourceText" multiline minRows={5}
          required={mode !== 'POLICY_QUESTION'} slotProps={{ htmlInput: { maxLength: 18000 } }} />}
        <FormControlLabel control={<Checkbox checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />}
          label="I confirm this is synthetic data and can be sent to the configured AI provider." />
        <Button variant="contained" type="submit" disabled={!confirmed || response.isLoading} sx={{ alignSelf: 'flex-start' }}>
          {response.isLoading ? 'Requesting analysis…' : 'Request analysis'}
        </Button>
      </Stack>
    </CardContent></Card>
    {response.isError && <Alert severity="error">Could not generate analysis. Check the request and provider configuration.</Alert>}
    {response.data && <Card variant="outlined"><CardContent><Stack spacing={2}>
      <Typography variant="h6" component="h2">AI analysis for human review</Typography>
      <Typography sx={{ whiteSpace: 'pre-wrap' }}>{response.data.summary}</Typography>
      {response.data.facts.map((fact, index) => <Box key={index}>
        <Typography fontWeight={650}>{fact.label}</Typography>
        <Typography>{fact.value}</Typography>
        <Typography variant="body2" color="text.secondary">Source · {fact.source}</Typography>
      </Box>)}
      {response.data.uncertainties.map((uncertainty, index) => <Alert severity="info" key={index}>{uncertainty}</Alert>)}
    </Stack></CardContent></Card>}
  </Stack>;
}
