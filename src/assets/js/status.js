(() => {
    const API = "https://status.salm.dev";
    const services = document.getElementById("status-services");
    const renews = document.getElementById("salm-dev-renews");
    const incidentsPanel = document.getElementById("status-incidents");
    const analytics = document.getElementById("status-analytics");

    const STALE_HEADER = "X-Stale";
    const STALE_RETRY_MS = 2000;
    const MAX_STALE_RETRIES = 3;
    const SEP = ' <span class="meta-sep" aria-hidden="true"></span> ';
    const regions = window.Intl && Intl.DisplayNames ? new Intl.DisplayNames(["en"], { type: "region" }) : null;
    let lastCheckAt = null;
    let staleRetries = 0;

    load(true);
    setInterval(() => {
        if (!document.hidden) load(false);
    }, 60000);
    setInterval(tickChecked, 1000);
    new ResizeObserver(tipTruncated).observe(document.querySelector(".panel-grid"));
    document.fonts.ready.then(tipTruncated);

    function load(first) {
        fetch(API)
            .then((res) => {
                if (!res.ok) throw new Error(res.status);
                retryWhileStale(res);
                return res.json();
            })
            .then(render)
            .catch(() => {
                if (!first) return;
                services.innerHTML = "<p>Failed to load status data.</p>";
            });
    }

    function retryWhileStale(res) {
        if (!res.headers.has(STALE_HEADER)) {
            staleRetries = 0;
            return;
        }
        if (staleRetries < MAX_STALE_RETRIES) {
            staleRetries++;
            setTimeout(() => load(false), STALE_RETRY_MS);
        }
    }

    function render(data) {
        const checks = data.checks || [];
        renderServices(checks);
        renderIncidents(data.incidents);
        renderStats(data.stats || {});
        tipTruncated();
        if (checks.length) document.body.dataset.status = checks.some((c) => c.down) ? "down" : "up";
    }

    function statRow(labelHtml, valueHtml, className) {
        return (
            '<div class="stat-row' +
            (className ? ` ${className}` : "") +
            '">' +
            '<span class="stat-label">' +
            labelHtml +
            "</span>" +
            '<span class="dot-leader"></span>' +
            '<span class="stat-value">' +
            valueHtml +
            "</span>" +
            "</div>"
        );
    }

    function section(rows) {
        if (!rows) return note("unavailable");
        if (!rows.length) return note("none");
        return `<div class="panel-rows">${rows.join("")}</div>`;
    }

    function panelHead(title, noteHtml) {
        return (
            '<div class="panel-head"><h2>' +
            title +
            "</h2>" +
            (noteHtml ? `<small class="section-note">${noteHtml}</small>` : "") +
            "</div>"
        );
    }

    function note(text) {
        return `<p class="text-muted text-small">${text}</p>`;
    }

    function urlLabel(url) {
        return String(url)
            .replace(/^https?:\/\//, "")
            .replace(/\/$/, "");
    }

    function hostLabel(url) {
        return urlLabel(url).split("/")[0];
    }

    function renderServices(checks) {
        const times = checks.map((c) => Date.parse(c.last_check_at)).filter((t) => !Number.isNaN(t));
        lastCheckAt = times.length ? Math.min.apply(null, times) : null;
        const checked = lastCheckAt ? `, checked <span class="checked-ago">${since(lastCheckAt)}</span> ago` : "";
        const rows = checks.length ? checks.map(serviceRow) : null;
        services.innerHTML = panelHead("Services", checks.length ? `(last 30 days${checked})` : "") + section(rows);
        renderRenewal(checks);
    }

    function renderRenewal(checks) {
        const site = checks.filter((c) => urlLabel(c.url) === "salm.dev")[0];
        const days = site?.domain ? site.domain.remaining_days : null;
        if (!renews || days == null) return;
        renews.textContent = days > 0 ? `renews in ${days}d` : "expired";
        renews.className = days > 0 ? "domain-active" : "domain-expired";
    }

    function since(at) {
        return formatDuration((Date.now() - at) / 1000);
    }

    function tickChecked() {
        const el = lastCheckAt && services.querySelector(".checked-ago");
        if (el) el.textContent = since(lastCheckAt);
    }

    function renderIncidents(incidents) {
        incidentsPanel.innerHTML = panelHead("Downtime") + section(incidents ? incidents.map(incidentRow) : null);
    }

    function serviceRow(c) {
        const up = !c.down;
        const dot = `<span class="status-dot ${up ? "up" : "down"}" title="${up ? "up" : "down"}"></span>`;
        const link = `<a href="${esc(c.url)}" target="_blank" data-full="${esc(urlLabel(c.url))}">${esc(c.alias || hostLabel(c.url))}</a>`;
        const uptime = c.uptime != null ? `${c.uptime.toFixed(2)}%` : "-";
        let html = statRow(dot + link, uptime);
        if (!up) {
            const downFor = c.down_since ? ` ${formatDuration((Date.now() - Date.parse(c.down_since)) / 1000)}` : "";
            const error = c.error ? SEP + errorLabel(c.error) : "";
            html += `<div class="stat-row-note">down${downFor}${error}</div>`;
        }
        return html;
    }

    function incidentRow(d) {
        const start = new Date(d.started_at || NaN);
        const started = !Number.isNaN(start.getTime());
        const date = started ? isoDate(start) : "-";
        const length = d.ended_at
            ? formatDuration(d.duration)
            : started
              ? `${formatDuration((Date.now() - start) / 1000)} so far`
              : "ongoing";
        const error = d.error ? `${SEP}<span class="dim">${errorLabel(d.error)}</span>` : "";
        return statRow(
            `<span class="stat-name" data-full="${esc(urlLabel(d.check))}">${esc(hostLabel(d.check))}</span>`,
            `<span class="dim">${date}</span>${SEP}${length}${error}`,
            "stat-row-wrap",
        );
    }

    function errorLabel(error) {
        const code = /^\d{3}\b/.exec(error);
        return code ? tipped(code[0], esc(error), esc(error)) : esc(error);
    }

    function tipped(text, tip, label, className) {
        return `<abbr tabindex="0"${className ? ` class="${className}"` : ""} aria-label="${label}" data-tip="${tip}">${text}</abbr>`;
    }

    function isoDate(t) {
        return `${t.getFullYear()}-${(`0${t.getMonth() + 1}`).slice(-2)}-${(`0${t.getDate()}`).slice(-2)}`;
    }

    function renderStats(s) {
        const rb = s.analytics || {};
        const cf = s.cloudflare;
        let served = "-";
        let cached = "";
        if (cf) {
            const bytes = cf.bytes || 0;
            const pctCached = bytes > 0 ? ((cf.cachedBytes || 0) / bytes) * 100 : 0;
            served = formatBytes(bytes);
            cached = `${pctCached.toFixed(0)}% cached`;
        }

        function allTime(n) {
            return n ? `${formatNumber(n)} total` : "";
        }

        analytics.innerHTML =
            panelHead("Site", "(in the last 7 days)") +
            '<div class="stat-tiles">' +
            statTile("Visitors", formatNumber(rb.users) + trend(rb.users, rb.prevUsers), allTime(rb.allUsers)) +
            statTile(
                "Pageviews",
                formatNumber(rb.pageviews) + trend(rb.pageviews, rb.prevPageviews),
                allTime(rb.allPageviews),
            ) +
            statTile(
                "Average visit",
                minutesSeconds(rb.duration) + trend(rb.duration, rb.prevDuration, minutesSeconds),
                rb.pagesPerVisit != null ? `${Number(rb.pagesPerVisit).toFixed(1)} pages` : "",
            ) +
            statTile("Served", served, cached) +
            "</div>" +
            (s.audience ? renderAudience(s.audience) : "");
    }

    function renderAudience(a) {
        function rows(list, label) {
            return list?.map((m) => statRow(label(m.value), percent(m.percentage)));
        }
        const pages = rows(a.pages, pageLink);
        const countries = rows(a.countries, (v) => name(countryName(v)));
        return (
            '<div class="panel-columns">' +
            "<div><h3>Pages</h3>" +
            section(pages) +
            "</div>" +
            "<div><h3>Countries</h3>" +
            section(countries) +
            "</div>" +
            "</div>"
        );
    }

    function pageLink(path) {
        let url;
        try {
            url = new URL(path, location.origin);
        } catch (_e) {
            return name(path);
        }
        if (url.origin !== location.origin) return name(path);
        return `<a href="${esc(url.pathname)}">${esc(path)}</a>`;
    }

    function name(text) {
        return `<span class="stat-name">${esc(text)}</span>`;
    }

    function tipTruncated() {
        document.querySelectorAll(".panel .stat-label > a, .panel .stat-name").forEach((el) => {
            const full = el.dataset.full || el.textContent;
            if (full !== el.textContent || el.scrollWidth > el.clientWidth) el.dataset.tip = full;
            else delete el.dataset.tip;
        });
    }

    function countryName(code) {
        try {
            return regions ? regions.of(code) : code;
        } catch (_e) {
            return code;
        }
    }

    function percent(n) {
        return n != null ? `${Number(n).toFixed(2)}%` : "-";
    }

    function trend(current, previous, format) {
        if (current == null || !Number(previous)) return "";
        const change = Math.round(((current - previous) / previous) * 100);
        if (!change) return "";
        const text = `${(change > 0 ? "+" : "") + change}%`;
        const tip = `${(format || formatNumber)(previous)} in the 7 days before`;
        return ` ${tipped(text, tip, `${text}, ${tip}`, `trend ${change > 0 ? "up" : "down"}`)}`;
    }

    function statTile(label, value, sub) {
        return (
            '<div class="stat-tile">' +
            '<span class="stat-tile-label">' +
            label +
            "</span>" +
            '<span class="stat-value">' +
            value +
            "</span>" +
            (sub ? `<span class="stat-tile-sub">${sub}</span>` : "") +
            "</div>"
        );
    }

    function formatNumber(n) {
        if (n == null) return "-";
        n = Number(n);
        if (n >= 999.5e3) return `${compact(n / 1e6)}M`;
        if (n >= 999.5) return `${compact(n / 1e3)}k`;
        return String(Math.round(n * 100) / 100);
    }

    function minutesSeconds(seconds) {
        if (seconds == null) return "-";
        const s = Math.round(seconds);
        if (s >= 3600) return formatDuration(s);
        if (s < 60) return `${s}s`;
        return `${Math.floor(s / 60)}m${s % 60 ? `${s % 60}s` : ""}`;
    }

    function compact(v) {
        return v.toFixed(v < 9.995 ? 2 : v < 99.95 ? 1 : 0);
    }

    function formatDuration(seconds) {
        if (seconds == null || Number.isNaN(seconds)) return "-";
        seconds = Math.max(0, seconds);
        const d = Math.floor(seconds / 86400);
        const h = Math.floor((seconds % 86400) / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        if (d) return `${d}d${h ? `${h}h` : ""}`;
        if (h) return `${h}h${m ? `${m}m` : ""}`;
        if (m) return `${m}m`;
        return `${Math.floor(seconds)}s`;
    }

    function formatBytes(n) {
        if (!n) return "0 B";
        const units = ["B", "KB", "MB", "GB", "TB"];
        let i = 0;
        while (n >= 999.5 && i < units.length - 1) {
            n /= 1024;
            i++;
        }
        return `${i === 0 ? n : compact(n)} ${units[i]}`;
    }

    function esc(s) {
        if (!s) return "";
        const d = document.createElement("div");
        d.textContent = s;
        return d.innerHTML.replace(/"/g, "&quot;");
    }
})();
