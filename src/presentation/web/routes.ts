import { Hono } from "hono";
import type { Container } from "../cli/container.js";
import { layout, escapeHtml } from "./layout.js";

export function createRoutes(container: Container): Hono {
  const app = new Hono();

  // ----- Home: Project list -----
  app.get("/", (c) => {
    const projects = container.listProjects.execute();
    let content: string;
    if (projects.length === 0) {
      content = `
        <div class="card">
          <h2>プロジェクト一覧</h2>
          <div class="empty">
            <p>プロジェクトがまだありません。</p>
            <p>CLIから <code>yoyaku project create</code> または <code>yoyaku project import</code> でプロジェクトを作成してください。</p>
          </div>
        </div>`;
    } else {
      const rows = projects
        .map((p) => {
          const bh = p.businessHours
            ? JSON.parse(p.businessHours)
            : null;
          const hours = bh ? `${bh.start} - ${bh.end}` : "-";
          return `<tr>
            <td><a href="/projects/${p.id}">${escapeHtml(p.name)}</a></td>
            <td>${p.description ? escapeHtml(p.description) : "-"}</td>
            <td>${hours}</td>
          </tr>`;
        })
        .join("");
      content = `
        <div class="card">
          <h2>プロジェクト一覧</h2>
          <table>
            <thead><tr><th>名前</th><th>説明</th><th>営業時間</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>`;
    }
    return c.html(layout("プロジェクト一覧", content));
  });

  // ----- Project detail -----
  app.get("/projects/:id", (c) => {
    const id = Number(c.req.param("id"));
    const project = container.showProject.execute(id);
    if (!project) {
      return c.html(
        layout("Not Found", `<div class="card"><p>プロジェクトが見つかりません。</p></div>`),
        404,
      );
    }

    const resources = container.listResources.execute(id);
    const groups = container.listGroups.execute(id);
    const today = new Date().toISOString().split("T")[0];

    const bh = project.businessHours
      ? JSON.parse(project.businessHours)
      : null;

    const resourceRows = resources
      .map((r) => {
        const groupName = r.groupId
          ? groups.find((g) => g.id === r.groupId)?.name ?? "-"
          : "-";
        return `<tr>
          <td>${escapeHtml(r.name)}</td>
          <td>${escapeHtml(r.type)}</td>
          <td>${escapeHtml(groupName)}</td>
          <td>${r.capacity}</td>
        </tr>`;
      })
      .join("");

    const content = `
      <div class="breadcrumb"><a href="/">ホーム</a> / ${escapeHtml(project.name)}</div>
      <div class="card">
        <h2>${escapeHtml(project.name)}</h2>
        ${project.description ? `<p>${escapeHtml(project.description)}</p>` : ""}
        ${bh ? `<p>営業時間: ${bh.start} - ${bh.end}</p>` : ""}
        <div style="margin-top: 1rem; display: flex; gap: 0.5rem;">
          <a href="/projects/${id}/available?date=${today}" class="btn btn-primary">空き状況を確認</a>
          <a href="/projects/${id}/reservations" class="btn btn-primary" style="background:#059669;">予約一覧</a>
        </div>
      </div>
      <div class="card">
        <h2>リソース</h2>
        ${
          resources.length === 0
            ? `<div class="empty">リソースがまだありません。</div>`
            : `<table>
                <thead><tr><th>名前</th><th>種類</th><th>グループ</th><th>容量</th></tr></thead>
                <tbody>${resourceRows}</tbody>
              </table>`
        }
      </div>`;

    return c.html(layout(project.name, content));
  });

  // ----- Available slots -----
  app.get("/projects/:id/available", (c) => {
    const id = Number(c.req.param("id"));
    const project = container.showProject.execute(id);
    if (!project) {
      return c.html(
        layout("Not Found", `<div class="card"><p>プロジェクトが見つかりません。</p></div>`),
        404,
      );
    }

    const date = c.req.query("date") || new Date().toISOString().split("T")[0];
    const duration = Number(c.req.query("duration")) || 60;

    const slots = container.getAvailableSlots.execute(id, date, duration);

    // Group slots by resource
    const slotsByResource = new Map<string, typeof slots>();
    for (const slot of slots) {
      const key = slot.resourceName ?? "指定なし";
      if (!slotsByResource.has(key)) {
        slotsByResource.set(key, []);
      }
      slotsByResource.get(key)!.push(slot);
    }

    let slotsHtml: string;
    if (slots.length === 0) {
      slotsHtml = `<div class="empty">この日に空いている枠はありません。</div>`;
    } else {
      slotsHtml = "";
      for (const [resourceName, resourceSlots] of slotsByResource) {
        slotsHtml += `<h3 style="margin-top:1rem;margin-bottom:0.5rem;font-size:0.95rem;color:#374151;">${escapeHtml(resourceName)}</h3>`;
        slotsHtml += `<div class="slots-grid">`;
        for (const slot of resourceSlots) {
          const params = new URLSearchParams({
            date,
            startTime: slot.start,
            endTime: slot.end,
            resourceId: String(slot.resourceId ?? ""),
          });
          slotsHtml += `<a href="/projects/${id}/reserve?${params.toString()}" class="slot">
            <div class="time">${slot.start} - ${slot.end}</div>
          </a>`;
        }
        slotsHtml += `</div>`;
      }
    }

    const content = `
      <div class="breadcrumb">
        <a href="/">ホーム</a> / <a href="/projects/${id}">${escapeHtml(project.name)}</a> / 空き状況
      </div>
      <div class="card">
        <h2>空き状況 - ${escapeHtml(project.name)}</h2>
        <div class="date-nav">
          <form method="get" action="/projects/${id}/available" style="display:flex;gap:0.5rem;align-items:center;">
            <label for="date">日付:</label>
            <input type="date" id="date" name="date" value="${escapeHtml(date)}" onchange="this.form.submit()">
            <label for="duration">時間(分):</label>
            <select name="duration" id="duration" onchange="this.form.submit()">
              <option value="30" ${duration === 30 ? "selected" : ""}>30分</option>
              <option value="60" ${duration === 60 ? "selected" : ""}>60分</option>
              <option value="90" ${duration === 90 ? "selected" : ""}>90分</option>
              <option value="120" ${duration === 120 ? "selected" : ""}>120分</option>
            </select>
          </form>
        </div>
        ${slotsHtml}
      </div>`;

    return c.html(layout(`空き状況 - ${project.name}`, content));
  });

  // ----- Reservation form -----
  app.get("/projects/:id/reserve", (c) => {
    const id = Number(c.req.param("id"));
    const project = container.showProject.execute(id);
    if (!project) {
      return c.html(
        layout("Not Found", `<div class="card"><p>プロジェクトが見つかりません。</p></div>`),
        404,
      );
    }

    const date = c.req.query("date") || "";
    const startTime = c.req.query("startTime") || "";
    const endTime = c.req.query("endTime") || "";
    const resourceId = c.req.query("resourceId") || "";
    const resources = container.listResources.execute(id);

    const resourceOptions = resources
      .map(
        (r) =>
          `<option value="${r.id}" ${String(r.id) === resourceId ? "selected" : ""}>${escapeHtml(r.name)}</option>`,
      )
      .join("");

    const content = `
      <div class="breadcrumb">
        <a href="/">ホーム</a> / <a href="/projects/${id}">${escapeHtml(project.name)}</a> / 予約
      </div>
      <div class="card">
        <h2>予約 - ${escapeHtml(project.name)}</h2>
        <form method="post" action="/projects/${id}/reserve">
          <div class="form-group">
            <label for="date">日付</label>
            <input type="date" id="date" name="date" value="${escapeHtml(date)}" required>
          </div>
          <div class="form-group">
            <label for="startTime">開始時刻</label>
            <input type="time" id="startTime" name="startTime" value="${escapeHtml(startTime)}" required>
          </div>
          <div class="form-group">
            <label for="endTime">終了時刻</label>
            <input type="time" id="endTime" name="endTime" value="${escapeHtml(endTime)}" required>
          </div>
          ${
            resources.length > 0
              ? `<div class="form-group">
                  <label for="resourceId">リソース</label>
                  <select id="resourceId" name="resourceId">
                    <option value="">指定なし</option>
                    ${resourceOptions}
                  </select>
                </div>`
              : ""
          }
          <div class="form-group">
            <label for="email">メールアドレス</label>
            <input type="email" id="email" name="email" required placeholder="example@email.com">
          </div>
          <button type="submit" class="btn btn-primary">予約する</button>
        </form>
      </div>`;

    return c.html(layout(`予約 - ${project.name}`, content));
  });

  // ----- Reservation submit -----
  app.post("/projects/:id/reserve", async (c) => {
    const id = Number(c.req.param("id"));
    const project = container.showProject.execute(id);
    if (!project) {
      return c.html(
        layout("Not Found", `<div class="card"><p>プロジェクトが見つかりません。</p></div>`),
        404,
      );
    }

    const body = await c.req.parseBody();
    const date = String(body["date"] || "");
    const startTime = String(body["startTime"] || "");
    const endTime = String(body["endTime"] || "");
    const email = String(body["email"] || "");
    const resourceIdStr = String(body["resourceId"] || "");
    const resourceId = resourceIdStr ? Number(resourceIdStr) : null;

    try {
      const reservation = container.createReservation.execute({
        projectId: id,
        email,
        startTime,
        endTime,
        date,
        resourceId,
      });

      const content = `
        <div class="breadcrumb">
          <a href="/">ホーム</a> / <a href="/projects/${id}">${escapeHtml(project.name)}</a> / 予約完了
        </div>
        <div class="alert alert-success">予約が完了しました。(ID: ${reservation.id})</div>
        <div class="card">
          <h2>予約内容</h2>
          <table>
            <tr><th>日付</th><td>${escapeHtml(reservation.date)}</td></tr>
            <tr><th>時間</th><td>${escapeHtml(reservation.startTime)} - ${escapeHtml(reservation.endTime)}</td></tr>
            <tr><th>メール</th><td>${escapeHtml(reservation.email)}</td></tr>
            <tr><th>ステータス</th><td><span class="badge badge-confirmed">確定</span></td></tr>
          </table>
          <div style="margin-top:1rem;">
            <a href="/projects/${id}/available?date=${escapeHtml(date)}" class="btn btn-primary btn-sm">空き状況に戻る</a>
            <a href="/projects/${id}/reservations" class="btn btn-primary btn-sm" style="background:#059669;">予約一覧</a>
          </div>
        </div>`;

      return c.html(layout("予約完了", content));
    } catch (e: unknown) {
      const errorMessage = e instanceof Error ? e.message : "予約に失敗しました";
      const content = `
        <div class="breadcrumb">
          <a href="/">ホーム</a> / <a href="/projects/${id}">${escapeHtml(project.name)}</a> / 予約
        </div>
        <div class="alert alert-error">${escapeHtml(errorMessage)}</div>
        <div class="card">
          <p><a href="/projects/${id}/reserve?date=${escapeHtml(date)}&startTime=${escapeHtml(startTime)}&endTime=${escapeHtml(endTime)}&resourceId=${resourceId ?? ""}">もう一度試す</a></p>
        </div>`;
      return c.html(layout("予約エラー", content), 400);
    }
  });

  // ----- Reservations list -----
  app.get("/projects/:id/reservations", (c) => {
    const id = Number(c.req.param("id"));
    const project = container.showProject.execute(id);
    if (!project) {
      return c.html(
        layout("Not Found", `<div class="card"><p>プロジェクトが見つかりません。</p></div>`),
        404,
      );
    }

    const dateFilter = c.req.query("date") || "";
    const reservations = container.listReservations.execute(
      id,
      dateFilter || undefined,
    );
    const resources = container.listResources.execute(id);

    let tableHtml: string;
    if (reservations.length === 0) {
      tableHtml = `<div class="empty">予約がありません。</div>`;
    } else {
      const rows = reservations
        .map((r) => {
          const resource = r.resourceId
            ? resources.find((res) => res.id === r.resourceId)
            : null;
          const badgeClass =
            r.status === "confirmed"
              ? "badge-confirmed"
              : r.status === "pending"
                ? "badge-pending"
                : "badge-rejected";
          const statusLabel =
            r.status === "confirmed"
              ? "確定"
              : r.status === "pending"
                ? "仮予約"
                : "却下";
          return `<tr>
            <td>${r.id}</td>
            <td>${escapeHtml(r.date)}</td>
            <td>${escapeHtml(r.startTime)} - ${escapeHtml(r.endTime)}</td>
            <td>${resource ? escapeHtml(resource.name) : "-"}</td>
            <td>${escapeHtml(r.email)}</td>
            <td><span class="badge ${badgeClass}">${statusLabel}</span></td>
          </tr>`;
        })
        .join("");
      tableHtml = `<table>
        <thead><tr><th>ID</th><th>日付</th><th>時間</th><th>リソース</th><th>メール</th><th>ステータス</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>`;
    }

    const content = `
      <div class="breadcrumb">
        <a href="/">ホーム</a> / <a href="/projects/${id}">${escapeHtml(project.name)}</a> / 予約一覧
      </div>
      <div class="card">
        <h2>予約一覧 - ${escapeHtml(project.name)}</h2>
        <form method="get" action="/projects/${id}/reservations" style="margin-bottom:1rem;display:flex;gap:0.5rem;align-items:center;">
          <label for="date">日付で絞り込み:</label>
          <input type="date" id="date" name="date" value="${escapeHtml(dateFilter)}">
          <button type="submit" class="btn btn-primary btn-sm">絞り込む</button>
          ${dateFilter ? `<a href="/projects/${id}/reservations" class="btn btn-sm" style="background:#6b7280;">クリア</a>` : ""}
        </form>
        ${tableHtml}
      </div>`;

    return c.html(layout(`予約一覧 - ${project.name}`, content));
  });

  return app;
}
