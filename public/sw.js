const ICON = '/icon.svg';

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const { todoId, preview } = event.notification.data || {};
  const tasks = [];

  if (event.action === 'done' && todoId && !preview) {
    tasks.push(
      fetch(`/api/todos/${todoId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ completed: true }),
      }).then(() =>
        self.clients.matchAll({ type: 'window' }).then((clients) => {
          clients.forEach((client) => client.postMessage({ type: 'TODO_DONE', todoId }));
        })
      )
    );
  } else if (todoId && !preview) {
    tasks.push(
      self.clients.matchAll({ type: 'window' }).then((clients) => {
        clients.forEach((client) =>
          client.postMessage({ type: 'REMINDER_DISMISSED', todoId })
        );
      })
    );
  }

  tasks.push(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      if (clients.length > 0) return clients[0].focus();
      return self.clients.openWindow('/');
    })
  );

  event.waitUntil(Promise.all(tasks));
});

self.addEventListener('notificationclose', (event) => {
  const { todoId, preview } = event.notification.data || {};
  if (todoId && !preview) {
    event.waitUntil(
      self.clients.matchAll({ type: 'window' }).then((clients) => {
        clients.forEach((client) =>
          client.postMessage({ type: 'REMINDER_DISMISSED', todoId })
        );
      })
    );
  }
});
