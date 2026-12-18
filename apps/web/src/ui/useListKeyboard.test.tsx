import { act, render, screen } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { resetCommandRegistry } from '../commands/registry.js';
import { useListKeyboard } from './useListKeyboard.js';

afterEach(() => resetCommandRegistry());

function List({ items }: { items: string[] }) {
  const list = useListKeyboard({
    count: items.length,
    getKey: (i) => items[i]!,
    onOpen: () => {},
    commands: { group: 'Test', noun: 'item' },
  });
  const { ref, ...handlers } = list.containerProps;
  return (
    <>
      <input aria-label="elsewhere" />
      <ul ref={ref as never} {...handlers}>
        {items.map((k, i) => (
          <li key={k} {...list.getItemProps(i)}>
            {k}
          </li>
        ))}
      </ul>
    </>
  );
}

test('restores focus to the remembered item when a commit leaves it on nothing', () => {
  const { rerender } = render(<List items={['a', 'b', 'c']} />);
  const b = screen.getByText('b');
  act(() => b.focus());
  // What a browser does to a focused node React moves: focus drops to the body.
  act(() => {
    b.blur();
    rerender(<List items={['c', 'b', 'a']} />);
  });
  expect(document.activeElement).toBe(screen.getByText('b'));
});

test('never takes focus back from somewhere else', () => {
  const { rerender } = render(<List items={['a', 'b', 'c']} />);
  act(() => screen.getByText('b').focus());
  act(() => screen.getByLabelText('elsewhere').focus());
  act(() => (document.activeElement as HTMLElement).blur());
  rerender(<List items={['c', 'b', 'a']} />);
  expect(document.activeElement).toBe(document.body);
});
