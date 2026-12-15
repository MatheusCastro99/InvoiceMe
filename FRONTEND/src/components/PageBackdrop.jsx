/**
 * The molten backdrop: a decorative band of blurred primary shapes at the top of every page, fading
 * into the canvas. It sits behind the navigation bar and the page (UI_Guidelines.md, "Glass") and is
 * hidden from assistive technology. The parent must be `relative isolate`.
 */
const PageBackdrop = () => (
  <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-96 overflow-hidden">
    <div className="absolute -top-24 left-[8%] h-72 w-96 rounded-full bg-primary opacity-40 blur-3xl" />
    <div className="absolute -top-16 left-[42%] h-64 w-md rounded-full bg-primary-hover opacity-30 blur-3xl" />
    <div className="absolute top-8 right-[6%] h-64 w-80 rounded-full bg-primary-soft blur-3xl" />
    <div className="absolute inset-x-0 bottom-0 h-48 bg-linear-to-b from-transparent to-canvas" />
  </div>
);

export default PageBackdrop;
