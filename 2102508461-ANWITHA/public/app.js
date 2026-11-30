const $ = (id) => document.getElementById(id);
let current = null;
let renderCount = 0;

// htmlLabels is on so that symbols such as < > " show correctly.
mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'default', htmlLabels: true, flowchart: { htmlLabels: true } });

function showStatus(message, isError = false) {
  $('status').textContent = message;
  $('status').className = isError ? 'error' : '';
}

const buttons = [...$('buttons').children];

async function generate(output) {
  const logic = $('logic').value.trim();
  if (logic.length < 5) return showStatus('Describe your logic first.', true);

  buttons.forEach((button) => (button.disabled = true));
  showStatus('Generating...');
  try {
    const response = await fetch('/api/web/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ logic, output }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error?.message || 'Request failed.');

    const svg = data.flowchart
      ? (await mermaid.render(`chart${++renderCount}`, data.flowchart.mermaid)).svg
      : '';
    current = data;

    $('title').textContent = data.title;
    $('empty').hidden = true;
    $('algorithmBox').hidden = !data.algorithm;
    $('algorithm').replaceChildren(
      ...(data.algorithm || []).map((step) => {
        const item = document.createElement('li');
        item.textContent = step;
        return item;
      }),
    );
    $('chartHeading').hidden = !svg;
    $('chart').innerHTML = svg;
    $('actions').hidden = !svg;
    showStatus('Done.');
  } catch (error) {
    showStatus(error.message, true);
  } finally {
    buttons.forEach((button) => (button.disabled = false));
  }
}

buttons.forEach((button) => button.addEventListener('click', () => generate(button.dataset.output)));

function save(blob, filename) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function svgSource() {
  const svg = $('chart').querySelector('svg').cloneNode(true);
  const [, , width, height] = svg.getAttribute('viewBox').split(/\s+/).map(Number);
  svg.setAttribute('width', width);
  svg.setAttribute('height', height);
  svg.style.maxWidth = '';
  return { text: new XMLSerializer().serializeToString(svg), width, height };
}

function downloadPng() {
  const { text, width, height } = svgSource();
  const image = new Image();
  image.onload = () => {
    const scale = Math.min(2, 8000 / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => save(blob, 'flowchart.png'));
  };
  image.onerror = () => showStatus('PNG download failed. Use SVG instead.', true);
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
}

$('actions').addEventListener('click', (event) => {
  const type = event.target.dataset.download;
  if (!type || !current?.flowchart) return;
  if (type === 'png') return downloadPng();
  if (type === 'svg') return save(new Blob([svgSource().text], { type: 'image/svg+xml' }), 'flowchart.svg');
  if (type === 'mmd') return save(new Blob([current.flowchart.mermaid], { type: 'text/plain' }), 'flowchart.mmd');
  const { title, nodes, edges } = current.flowchart;
  save(new Blob([JSON.stringify({ title, nodes, edges }, null, 2)], { type: 'application/json' }), 'flowchart.json');
});

$('downloadAlgorithm').addEventListener('click', () => {
  const steps = current.algorithm.map((step, index) => `${index + 1}. ${step}`);
  save(new Blob([[current.title, ...steps].join('\n')], { type: 'text/plain' }), 'algorithm.txt');
});
