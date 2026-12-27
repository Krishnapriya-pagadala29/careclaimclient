// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import AdminActions from './AdminActions.jsx';

afterEach(cleanup);

test('shows only supported actions for a recognized registry', () => {
  const send = vi.fn();
  render(<AdminActions path="api/policies" send={send} />);
  expect(screen.getByRole('heading', { name: 'Manage records' })).toBeInTheDocument();
  expect(screen.getByRole('combobox', { name: 'Choose an action' })).toBeInTheDocument();
  expect(send).not.toHaveBeenCalled();
});

test('omits write controls for an unsupported registry', () => {
  const send = vi.fn();
  const { container } = render(<AdminActions path="api/audit" send={send} />);
  expect(container).toBeEmptyDOMElement();
  expect(send).not.toHaveBeenCalled();
});
