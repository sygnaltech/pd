"use strict";
(() => {
  // src/filter.ts
  var BUTTON_SELECTOR = "[filter-to-set], [filter-to-group]";
  var CARD_SELECTOR = "[filter-set], [filter-group]";
  var SET_ATTR = "filter-set";
  var GROUP_ATTR = "filter-group";
  var TO_SET_ATTR = "filter-to-set";
  var TO_GROUP_ATTR = "filter-to-group";
  var CURRENT_ATTR = "filter-to-current";
  var LIST_ITEM_ROLES = ["listitem", "list-item"];
  function normalize(value) {
    return (value != null ? value : "").trim().toLowerCase();
  }
  function getToggleTarget(card) {
    const parent = card.parentElement;
    if (parent && LIST_ITEM_ROLES.indexOf(normalize(parent.getAttribute("role"))) !== -1) {
      return parent;
    }
    return card;
  }
  var Filter = class {
    constructor() {
      this.buttons = [];
      this.cards = [];
    }
    setup() {
      this.buttons = Array.from(document.querySelectorAll(BUTTON_SELECTOR));
      this.cards = Array.from(document.querySelectorAll(CARD_SELECTOR));
      if (!this.buttons.length)
        return;
      this.buttons.forEach((button) => {
        button.addEventListener("click", (e) => {
          e.preventDefault();
          this.apply(button);
        });
      });
      const initial = this.buttons.find(
        (button) => normalize(button.getAttribute(CURRENT_ATTR)) !== ""
      );
      if (initial)
        this.apply(initial);
    }
    apply(button) {
      const set = normalize(button.getAttribute(TO_SET_ATTR));
      const group = normalize(button.getAttribute(TO_GROUP_ATTR));
      this.buttons.filter((other) => normalize(other.getAttribute(TO_SET_ATTR)) === set).forEach((other) => {
        other.setAttribute(CURRENT_ATTR, other === button ? "true" : "");
      });
      this.cards.filter((card) => normalize(card.getAttribute(SET_ATTR)) === set).forEach((card) => {
        const visible = group === "" || normalize(card.getAttribute(GROUP_ATTR)) === group;
        getToggleTarget(card).style.display = visible ? "" : "none";
      });
    }
  };

  // src/page/clinic.ts
  var ClinicPage = class {
    constructor() {
      this.filter = new Filter();
    }
    setup() {
    }
    exec() {
      this.filter.setup();
    }
  };
})();
//# sourceMappingURL=clinic.js.map
