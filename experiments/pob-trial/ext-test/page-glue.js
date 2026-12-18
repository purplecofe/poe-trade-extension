window.__done = (m) => { window.__result = m; document.getElementById('out').textContent = JSON.stringify(m).slice(0, 2000); };
