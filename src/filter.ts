
/*
 * SITE
 * Filter | Attribute-driven show/hide filtering
 *
 * Buttons   [filter-to-set] [filter-to-group] [filter-to-current]
 * Cards     [filter-set]    [filter-group]
 *
 * A button only ever acts on the cards sharing its set, so several
 * independent filter groups can coexist on one page. A blank group on
 * the button - the "All" button - shows every card in that set.
 */

const BUTTON_SELECTOR = '[filter-to-set], [filter-to-group]';
const CARD_SELECTOR = '[filter-set], [filter-group]';

const SET_ATTR = 'filter-set';
const GROUP_ATTR = 'filter-group';
const TO_SET_ATTR = 'filter-to-set';
const TO_GROUP_ATTR = 'filter-to-group';
const CURRENT_ATTR = 'filter-to-current';

// Webflow renders Collection List items as role="listitem"
const LIST_ITEM_ROLES = ['listitem', 'list-item'];

function normalize(value: string | null): string {
    return (value ?? '').trim().toLowerCase();
}

/**
 * Webflow wraps each Collection List card in a role="listitem" element.
 * Hiding the card alone leaves that wrapper occupying a grid/flex slot,
 * so hide the wrapper instead whenever one is present.
 */
function getToggleTarget(card: HTMLElement): HTMLElement {
    const parent = card.parentElement;

    if (parent && LIST_ITEM_ROLES.indexOf(normalize(parent.getAttribute('role'))) !== -1) {
        return parent;
    }

    return card;
}

export class Filter {

    private buttons: HTMLElement[] = [];
    private cards: HTMLElement[] = [];

    setup(): void {

        this.buttons = Array.from(document.querySelectorAll<HTMLElement>(BUTTON_SELECTOR));
        this.cards = Array.from(document.querySelectorAll<HTMLElement>(CARD_SELECTOR));

        if (!this.buttons.length) return;

        this.buttons.forEach(button => {
            button.addEventListener('click', (e: Event) => {
                e.preventDefault();
                this.apply(button);
            });
        });

        // Honour whichever button is already marked current in the markup
        const initial = this.buttons.find(
            button => normalize(button.getAttribute(CURRENT_ATTR)) !== ''
        );

        if (initial) this.apply(initial);
    }

    /**
     * Apply a button's filter: mark it current within its own set, then
     * show the cards matching its set + group and hide the rest.
     */
    apply(button: HTMLElement): void {

        const set = normalize(button.getAttribute(TO_SET_ATTR));
        const group = normalize(button.getAttribute(TO_GROUP_ATTR));

        this.buttons
            .filter(other => normalize(other.getAttribute(TO_SET_ATTR)) === set)
            .forEach(other => {
                other.setAttribute(CURRENT_ATTR, other === button ? 'true' : '');
            });

        this.cards
            .filter(card => normalize(card.getAttribute(SET_ATTR)) === set)
            .forEach(card => {
                const visible = (group === '')
                    || (normalize(card.getAttribute(GROUP_ATTR)) === group);

                getToggleTarget(card).style.display = visible ? '' : 'none';
            });
    }

}
