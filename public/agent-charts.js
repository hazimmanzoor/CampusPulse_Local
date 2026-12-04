const specialistMoney = new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 2
});

function specialistChart(chart) {
  let visual;
  if (chart.type === 'donut') {
    const format = chart.unit === 'currency' ? value => specialistMoney.format(value) : String;
    visual = dashboardDonut(chart.groups, chart.center, chart.caption, format);
  } else if (chart.type === 'timeline') {
    const duration = Math.floor(chart.duration / 60) + 'h ' + chart.duration % 60 + 'm';
    visual = `<p class="specialist-chart-detail">${esc(chart.day)} · ${esc(chart.start)}–${esc(chart.end)} IST · ${duration}</p>
      <div class="specialist-timeline" aria-hidden="true">
        <span style="inset-inline-start:${chart.from / 14.4}%;width:${(chart.to-chart.from) / 14.4}%"></span>
      </div>
      <div class="specialist-ticks" aria-hidden="true"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span></div>`;
  } else {
    const max = Math.max(1, ...chart.groups.map(group => group.count));
    visual = `<ul class="demand-bars specialist-chart-bars">${chart.groups.map(group => `<li>
      <div><span>${esc(group.label)}</span><strong>${group.count}</strong></div>
      <div class="demand-scale" aria-hidden="true"><i style="width:${100 * group.count / max}%;background:var(--series-${group.color})"></i></div>
    </li>`).join('')}</ul>`;
  }
  return `<section class="specialist-chart"><h4>${esc(chart.title)}</h4>${visual}</section>`;
}

async function loadSpecialistInsights(epoch) {
  const panel = $('specialistInsights');
  if (!specialistEvent) {
    panel.innerHTML = '<p class="small">Select an approved event to see charts for this specialist.</p>';
    return;
  }
  panel.innerHTML = '<p class="small" role="status">Loading event data…</p>';
  try {
    const data = await api('/specialists/insights?event_id=' + specialistEvent + '&agent=' + specialistKey);
    if (epoch !== specialistEpoch || !panel.isConnected) return;
    panel.innerHTML = `<p class="specialist-insight-event">${esc(data.event)}</p>${data.charts.map(specialistChart).join('')}`;
  } catch (error) {
    if (epoch === specialistEpoch && panel.isConnected) panel.innerHTML = `<p class="error" role="alert">${esc(error.message)}</p>`;
  }
}

