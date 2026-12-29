/* This file is part of WebFields. The engine as a class of a WebAssembly module. Functions that can fail return what went
   wrong, or an empty text. */

#include <emscripten/bind.h>

#include "channel.hpp"
#include "nematic.hpp"
#include "scalar.hpp"

#include <memory>

using namespace emscripten;
using namespace webfields;

namespace
{
  /** A copy, because the memory of the module can move when it grows */
  template <typename T> val copied(const char* type, const std::vector<T>& data) { return val::global(type).new_(val(typed_memory_view(data.size(), data.data()))); }

  class Engine
  {
    template <typename F> static std::string attempt(F f)
    {
      try { f();  return ""; }
      catch (const std::exception& e) { std::string what = e.what();  return what.empty() ? "Something went wrong." : what; }
    }
    Scalar& scalar() const { if (auto* m = dynamic_cast<Scalar*>(_model.get())) return *m;  throw std::invalid_argument("This is for the model with one density."); }
    Rods& rods() const { if (auto* m = dynamic_cast<Rods*>(_model.get())) return *m;  throw std::invalid_argument("This is for the nematic."); }
    Nematic& nematic() const { if (auto* m = dynamic_cast<Nematic*>(_model.get())) return *m;  throw std::invalid_argument("This is for the nematic without walls."); }
    static void possible(int n) { if (n < 32 || n > 512) throw std::invalid_argument("The grid has to have between 32 and 512 points on each side."); }

  public:
    std::string make(const std::string& kind, int n, double cut, int seed)
    {
      return attempt([&]
      {
        possible(n);
        if (kind == "scalar") _model = std::make_unique<Scalar>(n, cut, static_cast<unsigned>(seed));
        else if (kind == "nematic") _model = std::make_unique<Nematic>(n, static_cast<unsigned>(seed));
        else throw std::invalid_argument("There is no model " + kind + ".");
        _kept.clear();
      });
    }
    /** A nematic between two walls. walls: "along", "across" or "free" */
    std::string channel(int n, double height, const std::string& walls, int seed)
    {
      return attempt([&]
      {
        possible(n);
        using Walls = Channel::Walls;
        if (walls != "along" && walls != "across" && walls != "free") throw std::invalid_argument("There are no walls " + walls + ".");
        _model = std::make_unique<Channel>(n, height, walls == "along" ? Walls::along : walls == "across" ? Walls::across : Walls::free, static_cast<unsigned>(seed));
        _kept.clear();
      });
    }
    std::string settings(const val& o)
    {
      return attempt([&]
      {
        const val keys = val::global("Object").call<val>("keys", o);
        for (int i = 0, n = keys["length"].as<int>(); i < n; i++)
        {
          const std::string key = keys[i].as<std::string>();
          _model->set(key, o[key].as<double>());
        }
      });
    }

    // How it begins
    std::string mixed(double mean, double rough) { return attempt([&] { scalar().mixed(mean, rough); }); }
    std::string domains(double first, double second, int inside) { return attempt([&] { scalar().domains(first, second, inside); }); }
    std::string halves() { return attempt([&] { scalar().halves(); }); }
    std::string aligned(double angle, double rough) { return attempt([&] { rods().aligned(angle, rough); }); }
    std::string random() { return attempt([&] { rods().random(); }); }
    std::string pair(double distance, double head) { return attempt([&] { nematic().pair(distance, head); }); }
    std::string load(const val& fields, double time, int steps)
    {
      return attempt([&]
      {
        std::vector<Array> table;
        for (int i = 0, n = fields["length"].as<int>(); i < n; i++) table.push_back(convertJSArrayToNumberVector<float>(fields[i]));
        _model->load(table);
        _model->clock(time, steps);
      });
    }

    // Changes by hand
    std::string paint(double x, double y, double radius, double value, bool keep) { return attempt([&] { scalar().paint(x, y, radius, value, keep); }); }
    std::string comb(double x, double y, double radius, double angle) { return attempt([&] { rods().comb(x, y, radius, angle); }); }
    std::string insert(double x1, double y1, double x2, double y2) { return attempt([&] { rods().insert(x1, y1, x2, y2); }); }
    std::string shake(double rms) { return attempt([&] { if (auto* m = dynamic_cast<Scalar*>(_model.get())) m->shake(rms); else rods().shake(rms); }); }
    void remember() { _kept.push_back({_model->fields(), _model->time(), _model->steps()}); }
    void forget_first() { if (!_kept.empty()) _kept.erase(_kept.begin()); }
    void go_back()
    {
      if (_kept.empty()) return;
      _model->fields(_kept.back().fields);
      _model->clock(_kept.back().time, _kept.back().steps);
      _kept.pop_back();
    }

    int run(int n) { return _model->run(n); }
    std::string message() const { return _model->message(); }

    // What there is to see
    int side() const { return _model->side(); }
    int fine() const { return _model->fine(); }
    int rows() const { return _model->rows(); }
    int tall() const { return _model->tall(); }
    double length() const { return _model->length(); }
    double height() const { return _model->height(); }
    /** Where the arrows are: columns, rows, the distance between columns, the height of the first row, the distance between rows */
    val places(int every)
    {
      const int n = _model->side() / every;
      const double each = _model->length() / _model->side() * every;
      std::vector<double> out = {static_cast<double>(n), static_cast<double>(n), each, 0, each};
      if (const auto* m = dynamic_cast<Channel*>(_model.get()))
      {
        const auto [first, skip] = m->spread(every);
        const double gap = m->height() / (m->rows() - 1);
        out = {static_cast<double>(n), static_cast<double>((m->rows() - 2 - first) / skip + 1), each, first * gap, skip * gap};
      }
      return copied("Float64Array", out);
    }
    val values(const std::string& name) { return copied("Float32Array", _model->values(name)); }
    val vectors(const std::string& name, int every) { return copied("Float32Array", _model->vectors(name, every)); }
    val status()
    {
      val o = val::object();
      for (const auto& [name, value] : _model->numbers()) o.set(name, value);
      o.set("time", _model->time());
      o.set("steps", static_cast<double>(_model->steps()));
      return o;
    }
    val strengths()
    {
      const Strengths s = _model->strengths();
      val o = val::object();
      o.set("k", copied("Float64Array", s.k));
      o.set("s", copied("Float64Array", s.s));
      return o;
    }
    /** Four numbers for each: x, y, area or charge, angle */
    val spots()
    {
      std::vector<double> out;
      for (const Spot& s : _model->spots()) out.insert(out.end(), {s.x, s.y, s.size, s.angle});
      return copied("Float64Array", out);
    }
    val table()
    {
      val out = val::array();
      for (const Array& a : _model->table()) out.call<void>("push", copied("Float32Array", a));
      return out;
    }

  private:
    struct Kept { std::vector<Field> fields;  double time;  long steps; };
    std::unique_ptr<Model> _model;
    std::vector<Kept> _kept;
  };

  val phases(double lambda, double zeta)
  {
    const auto p = Scalar::phases(lambda, zeta);
    val out = val::array();
    out.call<void>("push", p[0]);
    out.call<void>("push", p[1]);
    return out;
  }
}

EMSCRIPTEN_BINDINGS(webfields)
{
  function("phases", &phases);
  class_<Engine>("Engine")
    .constructor<>()
    .function("make", &Engine::make).function("channel", &Engine::channel).function("settings", &Engine::settings)
    .function("mixed", &Engine::mixed).function("domains", &Engine::domains).function("halves", &Engine::halves)
    .function("aligned", &Engine::aligned).function("random", &Engine::random).function("pair", &Engine::pair).function("load", &Engine::load)
    .function("paint", &Engine::paint).function("comb", &Engine::comb).function("insert", &Engine::insert).function("shake", &Engine::shake)
    .function("remember", &Engine::remember).function("forget_first", &Engine::forget_first).function("go_back", &Engine::go_back)
    .function("run", &Engine::run).function("message", &Engine::message)
    .function("side", &Engine::side).function("fine", &Engine::fine).function("length", &Engine::length)
    .function("rows", &Engine::rows).function("tall", &Engine::tall).function("height", &Engine::height).function("places", &Engine::places)
    .function("values", &Engine::values).function("vectors", &Engine::vectors).function("status", &Engine::status)
    .function("strengths", &Engine::strengths).function("spots", &Engine::spots).function("table", &Engine::table);
}
