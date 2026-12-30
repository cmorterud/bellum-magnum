export class CDP {
  sequence = 0;
  pending = new Map();
  listeners = new Map();

  constructor(socket) {
    this.socket = socket;
    socket.addEventListener("message", ({ data }) => {
      const message = JSON.parse(data);
      if (message.id) {
        const call = this.pending.get(message.id);
        if (!call) return;
        clearTimeout(call.timer);
        this.pending.delete(message.id);
        if (message.error) call.reject(Error(JSON.stringify(message.error)));
        else call.resolve(message.result);
      } else {
        for (const callback of this.listeners.get(message.method) ?? []) callback(message.params);
      }
    });
  }

  on(method, callback) {
    const list = this.listeners.get(method) ?? [];
    list.push(callback);
    this.listeners.set(method, list);
  }

  // Most calls answer in well under a minute. A screenshot waits for a fresh
  // software-rendered frame, which on the biggest maps can take longer.
  send(method, params = {}, timeout = 120_000) {
    return new Promise((resolve, reject) => {
      const id = ++this.sequence;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(Error("CDP timeout: " + method));
      }, timeout);
      this.pending.set(id, { resolve, reject, timer });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const response = await this.send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
      userGesture: true,
    });
    if (response.exceptionDetails) {
      const { text, exception } = response.exceptionDetails;
      throw Error(text + ": " + exception?.description);
    }
    return response.result.value;
  }

  close() {
    for (const call of this.pending.values()) {
      clearTimeout(call.timer);
      call.reject(Error("Browser closed"));
    }
    this.pending.clear();
    this.socket.close();
  }
}
