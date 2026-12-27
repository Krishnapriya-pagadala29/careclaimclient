import React, { useState } from 'react';
import { Alert, Box, Card, CardContent, CircularProgress, Stack, TextField, Typography } from '@mui/material';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const label = (status) => status.replaceAll('_', ' ').toLowerCase();

function Distribution({ title, data, color }) {
  if (data.length === 0) return null;
  return <Card variant="outlined"><CardContent>
    <Typography component="h2" variant="h6" mb={2}>{title}</Typography>
    <Box sx={{ height: 260, minWidth: 0 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data.map((row) => ({ ...row, label: label(row.status) }))} layout="vertical"
          margin={{ left: 8, right: 20 }}>
          <CartesianGrid stroke="#E2E8F0" horizontal={false} />
          <XAxis type="number" allowDecimals={false} />
          <YAxis type="category" dataKey="label" width={120} tick={{ fontSize: 12 }} />
          <Tooltip />
          <Bar dataKey="total" name="Records" fill={color} radius={[0, 4, 4, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </Box>
    <Typography component="p" variant="body2" color="text.secondary">
      {data.map(({ status, total }) => label(status) + ' ' + total).join(' · ')}
    </Typography>
  </CardContent></Card>;
}

export default function Overview({ api }) {
  const [range, setRange] = useState({ from: '', to: '' });
  const query = new URLSearchParams(Object.entries(range).filter(([, value]) => value));
  const { currentData, isError, isFetching } = api.useRecordsQuery('api/overview?' + query);
  return <Stack spacing={3}>
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
      {Object.keys(range).map((field) => <TextField key={field} type="date" size="small"
        label={field === 'from' ? 'From date' : 'Through date'} value={range[field]}
        slotProps={{ inputLabel: { shrink: true } }}
        onChange={(event) => setRange({ ...range, [field]: event.target.value })} />)}
    </Stack>
    {isFetching && !currentData && <CircularProgress aria-label="Loading overview" />}
    {isError && <Alert severity="error">Could not load the overview. Check the date range.</Alert>}
    {currentData && <>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))' }}>
        {Object.entries(currentData.metrics).map(([title, total]) => <Card key={title} variant="outlined">
          <CardContent><Typography color="text.secondary" variant="body2">{title}</Typography>
            <Typography component="p" variant="h4" fontWeight={720}>{total}</Typography></CardContent>
        </Card>)}
        <Card variant="outlined"><CardContent><Typography color="text.secondary" variant="body2">Simulated payments</Typography>
          <Typography component="p" variant="h4" fontWeight={720}>
            {new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(currentData.simulatedPayments ?? 0)}
          </Typography></CardContent></Card>
      </Box>
      {!!currentData.trend?.length && <Card variant="outlined"><CardContent>
        <Typography component="h2" variant="h6" mb={2}>Claims trend</Typography>
        <Box sx={{ height: 260, minWidth: 0 }}>
          <ResponsiveContainer width="100%" height="100%"><LineChart data={currentData.trend}>
            <CartesianGrid stroke="#E2E8F0" /><XAxis dataKey="week" /><YAxis allowDecimals={false} />
            <Tooltip /><Legend />
            <Line dataKey="submitted" name="Submitted" stroke="#12304A" isAnimationActive={false} />
            <Line dataKey="approved" name="Approved" stroke="#0D9488" isAnimationActive={false} />
            <Line dataKey="denied" name="Denied" stroke="#DC2626" isAnimationActive={false} />
          </LineChart></ResponsiveContainer>
        </Box>
      </CardContent></Card>}
      <Distribution title="Claims by status" data={currentData.claims} color="#12304A" />
      <Distribution title="Authorizations by status" data={currentData.authorizations} color="#0D9488" />
      {!currentData.claims.length && !currentData.authorizations.length && <Alert severity="info">
        No claims or authorization activity in this date range.
      </Alert>}
    </>}
  </Stack>;
}
