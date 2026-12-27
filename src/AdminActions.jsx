import React, { useState } from 'react';
import { Alert, Button, Card, CardContent, MenuItem, Stack, TextField, Typography } from '@mui/material';

const roles = ['ADMIN', 'MEMBER', 'PROVIDER', 'CLAIMS_ANALYST', 'MEDICAL_REVIEWER', 'PAYMENT_ANALYST', 'AUDITOR'];

const actions = {
  'api/users': [
    { label: 'Create account', path: 'api/users', fields: [
      ['email', 'Email', 'email'], ['displayName', 'Display name'], ['password', 'Temporary password', 'password'], ['role', 'Role', roles],
    ], prepare: ({ role, ...input }) => ({ ...input, roles: [role] }) },
    { label: 'Change account status', path: ({ id }) => 'api/users/' + id + '/active', method: 'PATCH',
      fields: [['id', 'Account reference'], ['active', 'Active', ['true', 'false'], 'boolean']] },
  ],
  'api/members': [
    { label: 'Enroll member', path: 'api/members', fields: [
      ['givenName', 'First name'], ['familyName', 'Last name'], ['birthDate', 'Birth date', 'date'],
      ['email', 'Email', 'email', 'optional'], ['phone', 'Phone', 'tel', 'optional'], ['userId', 'Account reference', 'text', 'optional'],
    ] },
    { label: 'Change member status', path: ({ id }) => 'api/members/' + id + '/status', method: 'PATCH',
      fields: [['id', 'Member reference'], ['status', 'Status', ['ACTIVE', 'INACTIVE', 'SUSPENDED', 'TERMINATED']]] },
  ],
  'api/providers': [
    { label: 'Register provider', path: 'api/providers', fields: [
      ['syntheticNpi', 'Synthetic NPI'], ['organization', 'Organization'], ['specialty', 'Specialty'],
      ['email', 'Email', 'email', 'optional'], ['phone', 'Phone', 'tel', 'optional'],
      ['inNetwork', 'In network', ['true', 'false'], 'boolean'], ['userId', 'Account reference', 'text', 'optional'],
    ] },
    { label: 'Change provider status', path: ({ id }) => 'api/providers/' + id + '/status', method: 'PATCH',
      fields: [['id', 'Provider reference'], ['active', 'Active', ['true', 'false'], 'boolean'],
        ['inNetwork', 'In network', ['true', 'false'], 'boolean']] },
  ],
  'api/policies': [
    { label: 'Create policy revision', path: 'api/policies', fields: [
      ['policyCode', 'Policy code'], ['revision', 'Revision', 'number'], ['name', 'Name'],
      ['startsOn', 'Start date', 'date'], ['endsOn', 'End date', 'date'],
      ['annualDeductible', 'Annual deductible', 'number'], ['outOfPocketMax', 'Out-of-pocket maximum', 'number'],
      ['costShareOrder', 'Cost-sharing order', ['DEDUCTIBLE_FIRST', 'COPAY_FIRST']],
    ] },
    { label: 'Configure benefit', path: ({ id, code }) => 'api/policies/' + id + '/benefits/' + encodeURIComponent(code),
      method: 'PUT', fields: [
        ['id', 'Policy reference'], ['code', 'Procedure code'], ['category', 'Category'],
        ['covered', 'Covered', ['true', 'false'], 'boolean'], ['inNetworkOnly', 'In network only', ['true', 'false'], 'boolean'],
        ['authorizationRequired', 'Prior authorization required', ['true', 'false'], 'boolean'],
        ['allowedPerUnit', 'Allowed per unit', 'number'], ['copayment', 'Copayment', 'number'],
        ['coinsurance', 'Coinsurance fraction', 'number'], ['annualPayableLimit', 'Annual payable limit', 'number', 'optional'],
      ] },
    { label: 'Activate policy', path: ({ id }) => 'api/policies/' + id + '/activate', fields: [['id', 'Policy reference']] },
    { label: 'Assign coverage', path: ({ id }) => 'api/policies/' + id + '/enrollments',
      fields: [['id', 'Policy reference'], ['memberId', 'Member reference'],
        ['startsOn', 'Coverage starts', 'date'], ['endsOn', 'Coverage ends', 'date']] },
  ],
};

export default function AdminActions({ path, send }) {
  const [label, setLabel] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [loading, setLoading] = useState(false);
  const choices = actions[path];
  if (!choices) return null;
  const action = choices.find((choice) => choice.label === label);
  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const fields = Object.fromEntries(action.fields.filter(([key]) => data.get(key) !== '')
      .map(([key, , type, mode]) => {
        const value = data.get(key);
        return [key, mode === 'boolean' ? value === 'true' : type === 'number' ? Number(value) : value];
      }));
    const url = typeof action.path === 'function' ? action.path(fields) : action.path;
    const body = { ...fields };
    delete body.id;
    delete body.code;
    setFeedback(null);
    setLoading(true);
    const result = await send({ url, method: action.method ?? 'POST', body: action.prepare ? action.prepare(body) : body });
    setLoading(false);
    if (result.error) {
      setFeedback({ severity: 'error', message: result.error.data?.detail ?? 'The change could not be saved. Check the fields and try again.' });
    } else {
      setFeedback({ severity: 'success', message: 'Changes saved.' });
      form.reset();
    }
  }
  return <Card variant="outlined" sx={{ mt: 3 }}>
    <CardContent>
      <Stack spacing={2}>
        <Typography variant="h6" component="h2">Manage records</Typography>
        <TextField select label="Choose an action" value={label} onChange={(event) => {
          setLabel(event.target.value); setFeedback(null);
        }} sx={{ maxWidth: 360 }}>
          {choices.map((choice) => <MenuItem key={choice.label} value={choice.label}>{choice.label}</MenuItem>)}
        </TextField>
        {action && <Stack component="form" spacing={2} key={action.label} onSubmit={submit}>
          {action.fields.map(([key, fieldLabel, type = 'text', mode]) => {
            const options = Array.isArray(type);
            return <TextField key={key} name={key} label={fieldLabel} required={mode !== 'optional'}
              type={options ? undefined : type} select={options} defaultValue={options ? '' : undefined}
              slotProps={{ inputLabel: type === 'date' ? { shrink: true } : undefined,
                htmlInput: type === 'number' ? { step: key === 'revision' ? '1' : 'any', min: '0' } : undefined }}>
              {options ? type.map((option) => <MenuItem key={option} value={option}>
                {option === 'true' ? 'Yes' : option === 'false' ? 'No' : option.replaceAll('_', ' ')}
              </MenuItem>) : null}
            </TextField>;
          })}
          <Button variant="contained" type="submit" disabled={loading} sx={{ alignSelf: 'flex-start' }}>
            {loading ? 'Saving…' : action.label}
          </Button>
        </Stack>}
        {feedback && <Alert severity={feedback.severity}>{feedback.message}</Alert>}
      </Stack>
    </CardContent>
  </Card>;
}
