import { View, div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { appHome, checking, layout, readTextFile, shared, writeTextFile, hc, home, nextCommand, notify, run, terminals, theme } from "herdr";

const name = "herdr-quick-shell";
const id = "quick-tools-shell";
function block(tree = layout()) {
  return tree?.children?.find(node => node.id === id);
}
function visible(node) {
  return node && !node.hidden;
}

const duration = 25 * 60 * 1000;
function shell() {
  return terminals().find(t => t.name === name && !t.address.includes("/") &&
    t.labels?.purpose === "quick-tools");
}

export default class QuickTools extends View {
  init(props, cx) {
    if (checking()) return;
    this.end = Number(localStorage.getItem("deadline")) || 0;
    cx.timer.every(1000, cx => {
      // Herdr closes floating windows on exit, but layout blocks need cleanup.
      const row = block();
      if (visible(row) && !this.starting && row.content.terminal !== shell()?.address)
        run("layout.hide", { id });
      if (!this.end) return;
      if (Date.now() >= this.end) {
        this.setEnd(0);
        notify({ title: "Pomodoro complete", body: "25 minutes elapsed.", level: "success" });
      }
      cx.notify();
    });
    cx.spawn(async cx => {
      for (;;) this.command(await nextCommand(), cx);
    });
  }

  setEnd(value) {
    this.end = value;
    localStorage.setItem("deadline", String(value));
  }

  command(action, cx) {
    if (action === "focus") {
      this.setEnd(this.end ? 0 : Date.now() + duration);
    } else if (action === "toggle") {
      const current = shell();
      if (this.starting) {
        this.pending = !this.pending;
      } else if (current && visible(block()) && block().content.terminal === current.address) {
        run("layout.hide", { id });
      } else {
        this.starting = this.pending = true;
        cx.spawn(async cx => {
          try {
            if (!current) {
              const result = await hc(["run", "--bg", "--json", "--no-parent",
                "--name", name, "--label", "purpose=quick-tools", "--cwd", home()]);
              if (result.code && !shell()) throw Error(result.stderr || result.stdout);
            }
            // Wait for the window's core subscription before mounting the block.
            for (let i = 0; !shell() && i < 100; i++) await cx.sleep(50);
            const terminal = shell()?.address;
            if (!terminal) throw Error("Herdr did not report the new shell.");
            if (!this.pending) return;
            const active = shared("layout");
            if (block()?.content?.terminal !== terminal) {
              // layout.set rejects deep trees. Send JSON text through the atomic
              // file API so saved clicks remain separate from the layout source.
              if (!active || /[/\\]/.test(active)) throw Error("Invalid layout name.");
              const path = appHome() + "/layouts/" + active + ".json";
              const original = await readTextFile(path);
              const tree = JSON.parse(original);
              if (tree?.type !== "column") throw Error("Quick Tools needs a column layout root.");
              if (!this.pending || shared("layout") !== active) return;
              // Keep the current tree and saved sizing. One quarter of the other
              // flexible rows' weight gives the shell one fifth of the total.
              const rest = tree.children.filter(child => child.id !== id);
              const weight = rest.reduce((sum, child) => child.hidden || child.size?.px != null
                ? sum : sum + (child.size?.weight ?? 1), 0);
              const top = { id, type: "block", size: { weight: (weight || 1) / 4 },
                content: { terminal } };
              top.hidden = true;
              tree.children = [top, ...rest];
              await writeTextFile(path, JSON.stringify(tree, null, 2) + "\n", original);
              for (let i = 0; i < 100 && block()?.content?.terminal !== terminal; i++)
                await cx.sleep(30);
              if (!this.pending || shared("layout") !== active) return;
              if (block()?.content?.terminal !== terminal) throw Error("Shell row did not load.");
            }
            run("layout.show", { id });
            // Focus only after Herdr has applied the layout change.
            for (let i = 0; i < 40; i++) {
              await cx.sleep(16);
              const mounted = block();
              if (!visible(mounted) || mounted.content.terminal !== terminal) continue;
              if (!this.pending || shell()?.address !== terminal) run("layout.hide", { id });
              else run("pane.focus", { terminal });
              return;
            }
            throw Error("Could not show the shell. Use an editable layout.");
          } catch (error) {
            notify({ title: "Quick shell", body: String(error), level: "error" });
          } finally {
            this.starting = false;
            cx.notify();
          }
        });
      }
    }
    cx.notify();
  }

  render() {
    const t = theme();
    const seconds = Math.max(0, Math.ceil(((this.end || 0) - Date.now()) / 1000));
    const pad = n => String(n).padStart(2, "0");
    const clock = pad(Math.floor(seconds / 60)) + ":" + pad(seconds % 60);
    const button = (id, label, active) => div().id(id).px(10).py(3)
      .cursor_pointer().text_color(active ? t.accent : t.foreground)
      .hover(s => s.bg(t.raised)).on_click((_, cx) => this.command(id, cx)).child(label);
    const open = visible(block());
    return h_flex().size_full().bg(t.surface).justify_end().text_size(13)
      .child(button("toggle", open ? "Hide shell" : "›_  Shell", open))
      .child(button("focus", this.end ? clock + "   Cancel" : "Start 25:00", !!this.end));
  }
}
