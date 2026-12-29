/* This file is part of WebFields. An active nematic between two walls. */

#include "channel.hpp"

#include <algorithm>

namespace webfields
{
  namespace { void check(bool good, const char* problem) { if (!good) throw std::invalid_argument(problem); } }

  Channel::Channel(int n, double height, Walls walls, unsigned seed, double finest)
    : Rods(n, seed), _height(height), _walls(walls), _row(n), _fineRow(fine())
  {
    check(std::isfinite(height) && height >= 4 && height <= length(), "The channel has to be at least 4 wide, and not wider than it is long.");
    _last = static_cast<int>(std::ceil(height / finest - 1e-6));
    _gap = height / _last;
    _count = _waves.band + 1;
    _stride = (_count + 3) / 4 * 4;
    _k.resize(_stride);
    for (int k = 0; k < _count; k++) _k[k] = static_cast<float>(2 * M_PI * k / length());
    const int waves = rows() * _stride, points = rows() * n;
    _fields.assign(2, Field(waves));
    for (Field* f : {&_p1, &_p2, &_p3, &_p4, &_p5, &_rest, &_su, &_sv, &_se1, &_se2, &_sw}) *f = Field(waves);
    for (Array* a : {&_q1y, &_q2y, &_s1, &_s2, &_turn, &_fx, &_fy}) a->resize(points);
    _psiRe.resize(waves);
    _psiIm.resize(waves);
  }

  // ------------------------------------------------------------------------------------------- waves along the channel

  /** Two real fields travel together as one complex one. waves(p) gives wave p of both, where p counts through all rows. */
  template <typename F> void Channel::make(RowFFT& fft, Array& a, Array& b, F waves) const
  {
    const int n = fft.size();
    a.assign(rows() * n, 0.0f);
    b.assign(rows() * n, 0.0f);
    for (int j = 0; j <= _last; j++)
    {
      float *x = &a[j * n], *y = &b[j * n];
      const Two mean = waves(j * _stride);
      x[0] = mean.ar;
      y[0] = mean.br;
      for (int k = 1; k < _count; k++)
      {
        const Two t = waves(j * _stride + k);
        x[k] = t.ar - t.bi;
        y[k] = t.ai + t.br;
        x[n - k] = t.ar + t.bi;
        y[n - k] = t.br - t.ai;
      }
    }
    fft.inverse(a, b);
  }

  /** Both arrays are used up. */
  template <typename F> void Channel::split(Array& a, Array& b, F take)
  {
    const int n = side();
    _row.forward(a, b);
    for (int j = 0; j <= _last; j++)
    {
      const float *x = &a[j * n], *y = &b[j * n];
      take(j * _stride, Two{x[0], 0, y[0], 0});
      for (int k = 1; k < _count; k++)
      {
        const float ar = x[k], ai = y[k], br = x[n - k], bi = y[n - k];
        take(j * _stride + k, Two{0.5f * (ar + br), 0.5f * (ai - bi), 0.5f * (ai + bi), 0.5f * (br - ar)});
      }
    }
  }

  void Channel::make(Array& a, Array& b, const Field& f, const Field& g) { make(_row, a, b, [&](int p) { return Two{f.re[p], f.im[p], g.re[p], g.im[p]}; }); }
  void Channel::split(Array& a, Array& b, Field& f, Field& g) { split(a, b, [&](int p, const Two& t) { f.re[p] = t.ar;  f.im[p] = t.ai;  g.re[p] = t.br;  g.im[p] = t.bi; }); }

  /** The derivative across the channel */
  void Channel::slope(const Array& q, Array& out) const
  {
    const int n = side(), m = _last;
    const float f = static_cast<float>(0.5 / _gap), wall = held() ? f : 0;
    out.resize(q.size());
    for (int i = 0; i < n; i++)
    {
      out[i] = wall * (4 * q[n + i] - 3 * q[i] - q[2 * n + i]);
      out[m * n + i] = wall * (3 * q[m * n + i] - 4 * q[(m - 1) * n + i] + q[(m - 2) * n + i]);
    }
    for (int p = n; p < m * n; p++) out[p] = f * (q[p + n] - q[p - n]);
  }

  // ---------------------------------------------------------------------------------------------------------- matrices

  /** Replace the bands of a matrix by its factors. */
  template <typename T, typename B> static void factor(B& f, int from, int to, int stride)
  {
    for (int j = from; j <= to; j++)
    {
      T *__restrict d = &f.d[j * stride], *__restrict one = &f.one[j * stride], *__restrict two = &f.two[j * stride];
      if (j > from)
      {
        const T *__restrict before = &f.d[(j - 1) * stride], *__restrict l1 = &f.one[(j - 1) * stride], *__restrict l2 = &f.two[(j - 1) * stride];
        for (int k = 0; k < stride; k++)
        {
          d[k] -= l1[k] * l1[k] * before[k];
          one[k] -= l2[k] * l1[k] * before[k];
        }
      }
      if (j > from + 1)
      {
        const T *__restrict before = &f.d[(j - 2) * stride], *__restrict l2 = &f.two[(j - 2) * stride];
        for (int k = 0; k < stride; k++) d[k] -= l2[k] * l2[k] * before[k];
      }
      for (int k = 0; k < stride; k++)
      {
        const T each = 1 / d[k];
        one[k] *= each;
        two[k] *= each;
      }
    }
  }

  /** Solve for one right hand side, which is replaced by the result. */
  template <typename T, typename B> static void solve(const B& f, T* x, int from, int to, int stride)
  {
    for (int j = from; j <= to; j++)
    {
      T* __restrict here = x + j * stride;
      if (j > from) { const T *__restrict l = &f.one[(j - 1) * stride], *__restrict y = x + (j - 1) * stride;  for (int k = 0; k < stride; k++) here[k] -= l[k] * y[k]; }
      if (j > from + 1) { const T *__restrict l = &f.two[(j - 2) * stride], *__restrict y = x + (j - 2) * stride;  for (int k = 0; k < stride; k++) here[k] -= l[k] * y[k]; }
    }
    for (int j = to; j >= from; j--)
    {
      T* __restrict here = x + j * stride;
      const T* __restrict d = &f.d[j * stride];
      for (int k = 0; k < stride; k++) here[k] /= d[k];
      if (j < to) { const T *__restrict l = &f.one[j * stride], *__restrict y = x + (j + 1) * stride;  for (int k = 0; k < stride; k++) here[k] -= l[k] * y[k]; }
      if (j < to - 1) { const T *__restrict l = &f.two[j * stride], *__restrict y = x + (j + 2) * stride;  for (int k = 0; k < stride; k++) here[k] -= l[k] * y[k]; }
    }
  }

  /** What viscosity and friction take from the flow of a stream function, on the points: eta w^2 + f (u^2 + v^2), where
      w = k^2 psi - psi''. On the walls, psi' = 0 and w = -psi''. psi = 0 on the lower wall. On the upper one it is the
      amount that flows through the channel, so there it is unknown for the mean flow and zero for all other waves. */
  void Channel::prepareStokes()
  {
    if (_stokesOf == std::array<double, 2>{_eta, _friction}) return;
    _stokesOf = {_eta, _friction};
    const int m = _last;
    const double e = 1 / (_gap * _gap), s = 0.25 * e;
    for (auto* x : {&_stokes.d, &_stokes.one, &_stokes.two}) x->assign(rows() * _stride, 0.0);
    for (int j = 1; j <= m; j++)
      for (int k = 0; k < _stride; k++)
      {
        const std::size_t at = j * _stride + k;
        const double k2 = static_cast<double>(_k[k]) * _k[k], middle = k2 + 2 * e;
        if (j == m && _k[k] != 0) { _stokes.d[at] = 1;  continue; }
        const double beside = (j == 1 || j == m - 1 ? 2 : 1) * e * e;
        _stokes.d[at] = j == m ? _eta * 3 * e * e + _friction * s
          : _eta * (middle * middle + e * e + beside) + _friction * (k2 + s * ((j > 1) + (j < m - 1)));
        const bool last = _k[k] == 0;                                             // is there a row m?
        if (j < m - 1 || (j == m - 1 && last)) _stokes.one[at] = -2 * _eta * middle * e;
        if (j < m - 2 || (j == m - 2 && last)) _stokes.two[at] = _eta * e * e - _friction * s;
      }
    factor<double>(_stokes, 1, m, _stride);
  }

  /** 1 + dt (L + c L^2) with L = k^2 - d^2/dy^2. L is diffusion. The flow that follows from the elastic forces also makes
      short waves decay, with a rate of up to `stiff` k^2, and c is just large enough that this stays stable. For long waves
      it is next to nothing, and it is added on both sides. */
  void Channel::prepareRelax(double dt)
  {
    if (_relaxOf == std::array<double, 3>{dt, _xi, _eta}) return;
    _relaxOf = {dt, _xi, _eta};
    const double stiff = (1 + std::abs(_xi)) * (1 + std::abs(_xi)) / (2 * _eta), more = stiff * stiff / (4 * std::max(0.5, 1 / dt - 2)), o = -1 / (_gap * _gap);
    const int from = held() ? 1 : 0, to = _last - from;
    for (auto* x : {&_relax.d, &_relax.one, &_relax.two}) x->assign(rows() * _stride, 0.0f);
    for (int j = from; j <= to; j++)
      for (int k = 0; k < _stride; k++)
      {
        const std::size_t at = j * _stride + k;
        const double k2 = static_cast<double>(_k[k]) * _k[k];
        const auto middle = [&](int row) { return weight(row) * k2 - (2 * weight(row)) * o; };
        const double w = weight(j), a = middle(j);
        double d = a * a / w;
        if (j > from) d += o * o / weight(j - 1);
        if (j < to) d += o * o / weight(j + 1);
        _relax.d[at] = static_cast<float>(w + dt * (a + more * d));
        if (j < to) _relax.one[at] = static_cast<float>(dt * (o + more * (a * o / w + o * middle(j + 1) / weight(j + 1))));
        if (j < to - 1) _relax.two[at] = static_cast<float>(dt * more * o * o / weight(j + 1));
      }
    factor<float>(_relax, from, to, _stride);
  }

  void Channel::relax(Field& f) const
  {
    const int from = held() ? 1 : 0, to = _last - from;
    for (Array* a : {&f.re, &f.im})
    {
      for (int j : {0, _last}) for (int k = 0; k < _stride; k++) (*a)[j * _stride + k] *= held() ? 0.0f : 0.5f;
      solve<float>(_relax, a->data(), from, to, _stride);
    }
  }

  // ------------------------------------------------------------------------------------------------------------ motion

  void Channel::flow()
  {
    const Field &f = _fields[0], &g = _fields[1];
    const int n = side(), m = _last, W = _stride, count = rows() * n;
    const auto wave = [&](int p) { return _k[p % W]; };
    make(_q1, _q2, f, g);
    make(_row, _q1x, _q2x, [&](int p) { const float k = wave(p);  return Two{-k * f.im[p], k * f.re[p], -k * g.im[p], k * g.re[p]}; });
    make(_row, _h1, _h2, [&](int p) { const float k2 = wave(p) * wave(p);  return Two{-k2 * f.re[p], -k2 * f.im[p], -k2 * g.re[p], -k2 * g.im[p]}; });
    slope(_q1, _q1y);
    slope(_q2, _q2y);
    const float e = static_cast<float>(1 / (_gap * _gap)), xi = static_cast<float>(_xi), alpha = static_cast<float>(_alpha);
    for (const auto& [q, h] : {std::pair{&_q1, &_h1}, std::pair{&_q2, &_h2}})
    {
      const float* __restrict a = q->data();
      float* __restrict b = h->data();
      for (int p = n; p < m * n; p++) b[p] += e * (a[p + n] - 2 * a[p] + a[p - n]);
      if (held()) continue;
      for (int i = 0; i < n; i++)
      {
        b[i] += 2 * e * (a[n + i] - a[i]);
        b[m * n + i] += 2 * e * (a[(m - 1) * n + i] - a[m * n + i]);
      }
    }
    for (int p = 0; p < count; p++)
    {
      const float bulk = 4 * (_q1[p] * _q1[p] + _q2[p] * _q2[p]) - 1;
      _h1[p] -= bulk * _q1[p];
      _h2[p] -= bulk * _q2[p];
    }
    if (held())                                                                   // on the walls, what the rows next to them lead to
      for (Array* h : {&_h1, &_h2})
        for (int i = 0; i < n; i++)
        {
          (*h)[i] = 2 * (*h)[n + i] - (*h)[2 * n + i];
          (*h)[m * n + i] = 2 * (*h)[(m - 1) * n + i] - (*h)[(m - 2) * n + i];
        }
    {
      const float *__restrict q1 = _q1.data(), *__restrict q2 = _q2.data(), *__restrict ax = _q1x.data(), *__restrict ay = _q1y.data(), *__restrict bx = _q2x.data(), *__restrict by = _q2y.data(), *__restrict h1 = _h1.data(), *__restrict h2 = _h2.data();
      float *__restrict s1 = _s1.data(), *__restrict s2 = _s2.data(), *__restrict t = _turn.data(), *__restrict fx = _fx.data(), *__restrict fy = _fy.data();
      for (int p = 0; p < count; p++)
      {
        const float S = 2 * xi * std::sqrt(q1[p] * q1[p] + q2[p] * q2[p]);
        s1[p] = -S * h1[p] - alpha * q1[p];                                       // symmetric stress
        s2[p] = -S * h2[p] - alpha * q2[p];
        t[p] = 2 * (q1[p] * h2[p] - q2[p] * h1[p]);                               // antisymmetric stress
        fx[p] = -2 * (h1[p] * ax[p] + h2[p] * bx[p]);                             // force of the elastic energy
        fy[p] = -2 * (h1[p] * ay[p] + h2[p] * by[p]);
      }
    }
    split(_s1, _s2, _p1, _p2);
    split(_turn, _fx, _p3, _p4);
    _b.assign(count, 0.0f);
    split(_fy, _b, _p5, _rest);

    // The power of all forces, as the numbers that belong to psi on every row
    prepareStokes();
    const double E = 1 / (_gap * _gap), D = 0.5 / _gap;
    const auto beside = [&](int j, int k) -> std::array<double, 2>                 // what belongs to u = psi'. It is zero on the walls.
    {
      if (j <= 0 || j >= m) return {0, 0};
      const std::size_t p = j * W + k;
      return {-2.0 * _k[k] * _p1.im[p] + _p4.re[p], 2.0 * _k[k] * _p1.re[p] + _p4.im[p]};
    };
    for (int j = 1; j <= m; j++)
      for (int k = 0; k < W; k++)
      {
        const std::size_t p = j * W + k;
        const auto below = beside(j - 1, k), above = beside(j + 1, k);
        if (j == m)                                                               // only the mean flow gets through
        {
          _psiRe[p] = k ? 0 : E * (static_cast<double>(_p2.re[p]) + _p3.re[p] - _p2.re[p - W] - _p3.re[p - W]) + D * below[0];
          _psiIm[p] = 0;
          continue;
        }
        const double q = _k[k], q2 = q * q;
        const auto bend = [&](const Array& a, const Array& b) { return E * (static_cast<double>(a[p + W]) + b[p + W] + a[p - W] + b[p - W] - 2 * (static_cast<double>(a[p]) + b[p])); };
        _psiRe[p] = D * (below[0] - above[0]) - bend(_p2.re, _p3.re) + q2 * (static_cast<double>(_p3.re[p]) - _p2.re[p]) - q * _p5.im[p];
        _psiIm[p] = D * (below[1] - above[1]) - bend(_p2.im, _p3.im) + q2 * (static_cast<double>(_p3.im[p]) - _p2.im[p]) + q * _p5.re[p];
      }
    for (std::vector<double>* psi : {&_psiRe, &_psiIm})
    {
      std::fill(psi->begin(), psi->begin() + W, 0.0);
      solve<double>(_stokes, psi->data(), 1, m, W);
    }

    // The flow and its gradients
    for (int j = 0; j <= m; j++)
      for (int k = 0; k < W; k++)
      {
        const std::size_t p = j * W + k;
        const double q = _k[k];
        const auto part = [&](const std::vector<double>& psi, double& first, double& second)
        {
          first = j == 0 || j == m ? 0 : D * (psi[p + W] - psi[p - W]);
          second = j == 0 ? 2 * E * (psi[p + W] - psi[p]) : j == m ? 2 * E * (psi[p - W] - psi[p]) : E * (psi[p + W] - 2 * psi[p] + psi[p - W]);
        };
        double re1, re2, im1, im2;
        part(_psiRe, re1, re2);
        part(_psiIm, im1, im2);
        const double re = _psiRe[p], im = _psiIm[p], q2 = q * q;
        _su.re[p] = static_cast<float>(re1);
        _su.im[p] = static_cast<float>(im1);
        _sv.re[p] = static_cast<float>(q * im);
        _sv.im[p] = static_cast<float>(-q * re);
        _se1.re[p] = static_cast<float>(-q * im1);
        _se1.im[p] = static_cast<float>(q * re1);
        _se2.re[p] = static_cast<float>(0.5 * (re2 + q2 * re));
        _se2.im[p] = static_cast<float>(0.5 * (im2 + q2 * im));
        _sw.re[p] = static_cast<float>(q2 * re - re2);
        _sw.im[p] = static_cast<float>(q2 * im - im2);
      }
  }

  double Channel::step()
  {
    flow();
    make(_u, _v, _su, _sv);
    make(_e1, _e2, _se1, _se2);
    make(_w, _a, _sw, _rest);
    const int n = side(), count = rows() * n;
    const float xi = static_cast<float>(_xi);
    {
      const float *__restrict q1 = _q1.data(), *__restrict q2 = _q2.data(), *__restrict ax = _q1x.data(), *__restrict ay = _q1y.data(), *__restrict bx = _q2x.data(), *__restrict by = _q2y.data();
      const float *__restrict u = _u.data(), *__restrict v = _v.data(), *__restrict w = _w.data(), *__restrict e1 = _e1.data(), *__restrict e2 = _e2.data();
      float *__restrict h1 = _h1.data(), *__restrict h2 = _h2.data();
      for (int p = 0; p < count; p++)
      {
        const float S = xi * 2 * std::sqrt(q1[p] * q1[p] + q2[p] * q2[p]);
        h1[p] += S * e1[p] - w[p] * q2[p] - u[p] * ax[p] - v[p] * ay[p];
        h2[p] += S * e2[p] + w[p] * q1[p] - u[p] * bx[p] - v[p] * by[p];
      }
    }
    float fastest = 0;
    for (int p = 0; p < count; p++) fastest = std::max(fastest, _u[p] * _u[p] + _v[p] * _v[p]);
    const double dt = std::min(_dt, 0.5 * _gap / std::sqrt(fastest + 1e-12));
    prepareRelax(dt);
    split(_h1, _h2, _p1, _p2);
    for (const auto& [change, f] : {std::pair{&_p1, &_fields[0]}, std::pair{&_p2, &_fields[1]}})
    {
      relax(*change);
      const float h = static_cast<float>(dt);
      for (std::size_t p = 0; p < f->re.size(); p++)
      {
        f->re[p] += h * change->re[p];
        f->im[p] += h * change->im[p];
      }
    }
    return dt;
  }

  double Channel::size() const
  {
    double sum = 0;
    for (const Field& f : _fields)
      for (int j = 0; j <= _last; j++)
        for (int k = 0; k < _count; k++)
        {
          const double re = f.re[j * _stride + k], im = f.im[j * _stride + k];
          sum += (k ? 2 : 1) * weight(j) * (re * re + im * im);
        }
    return sum / _last;
  }

  // ---------------------------------------------------------------------------------------------------- how it begins

  void Channel::hold(Array& q1, Array& q2) const
  {
    if (!held()) return;
    const float q = _walls == Walls::along ? 0.5f : -0.5f;
    for (int row : {0, _last})
    {
      std::fill_n(q1.begin() + row * side(), side(), q);
      std::fill_n(q2.begin() + row * side(), side(), 0.0f);
    }
  }

  void Channel::aligned(double angle, double rough)
  {
    if (held()) angle = _walls == Walls::along ? 0 : 0.5 * M_PI;
    const int count = rows() * side();
    load({Array(count, static_cast<float>(0.5 * std::cos(2 * angle))), Array(count, static_cast<float>(0.5 * std::sin(2 * angle)))});
    shake(rough);
  }

  void Channel::shake(double rms)
  {
    if (!(rms > 0)) return;
    std::vector<Array> q = table();
    const int n = side(), m = _last;
    for (Array& each : q)
    {
      Array x(rows() * n), none(rows() * n);
      _random.normal(x);
      Field f(rows() * _stride), rest(rows() * _stride);
      split(x, none, f, rest);
      make(x, none, f, rest);                                                     // without the waves that the model does not have
      for (int k = 0; k < 2; k++)                                                 // and smoother across the channel
      {
        const Array y = x;
        for (int p = n; p < m * n; p++) x[p] = 0.25f * (y[p - n] + 2 * y[p] + y[p + n]);
      }
      double sum = 0;
      for (float v : x) sum += static_cast<double>(v) * v;
      const float factor = static_cast<float>(rms / std::sqrt(sum / x.size()));
      for (std::size_t p = 0; p < x.size(); p++) each[p] += factor * x[p];
    }
    load(q);
  }

  std::vector<Array> Channel::table()
  {
    std::vector<Array> out(2);
    make(out[0], out[1], _fields[0], _fields[1]);
    return out;
  }

  void Channel::load(const std::vector<Array>& table)
  {
    examine(table, rows() * side());
    _a = table[0];
    _b = table[1];
    hold(_a, _b);
    split(_a, _b, _fields[0], _fields[1]);
    _message.clear();
  }

  // -------------------------------------------------------------------------------------------------- what is measured

  Array Channel::values(const std::string& name)
  {
    Array a, b;
    const auto shown = [&](const Field& f, const Field& g) { make(_fineRow, a, b, [&](int p) { return Two{f.re[p], f.im[p], g.re[p], g.im[p]}; }); };
    if (name == "vorticity")
    {
      flow();
      shown(_sw, _rest);
    }
    else if (name == "speed")
    {
      flow();
      shown(_su, _sv);
      for (std::size_t p = 0; p < a.size(); p++) a[p] = std::sqrt(a[p] * a[p] + b[p] * b[p]);
    }
    else
    {
      shown(_fields[0], _fields[1]);
      if (!shade(name, a, b)) throw std::invalid_argument("There is no quantity " + name + ".");
    }
    return a;
  }

  std::array<int, 2> Channel::spread(int every) const
  {
    const int skip = std::max(1, static_cast<int>(std::lround(every * SPACING / _gap))), spaces = std::max(0, _last - 2) / skip;
    return {(_last - spaces * skip) / 2, skip};
  }

  Array Channel::vectors(const std::string& name, int every)
  {
    check((name == "flow" || name == "director") && every > 0, "There are no such arrows.");
    Array a, b, out;
    if (name == "flow") flow();
    if (name == "director") make(a, b, _fields[0], _fields[1]);
    else make(a, b, _su, _sv);
    const auto [first, skip] = spread(every);
    for (int j = first; j < _last; j += skip)
      for (int i = 0; i < side(); i += every)
      {
        out.push_back(a[j * side() + i]);
        out.push_back(b[j * side() + i]);
      }
    return out;
  }

  Numbers Channel::numbers()
  {
    flow();
    make(_u, _v, _su, _sv);
    make(_e1, _e2, _se1, _se2);
    make(_w, _a, _sw, _rest);
    const int n = side();
    double energy = 0, order = 0, relax = 0, speed = 0, spin = 0, power = 0, mean1 = 0, mean2 = 0;
    const auto square = [](double x) { return x * x; };
    for (int j = 0; j <= _last; j++)
      for (int i = 0; i < n; i++)
      {
        const int p = j * n + i;
        const double w = weight(j), q1 = _q1[p], q2 = _q2[p], S2 = 4 * (q1 * q1 + q2 * q2);
        energy += w * (square(_q1x[p]) + square(_q2x[p]) + 0.125 * square(S2 - 1));
        if (j < _last) energy += (square(_q1[p + n] - q1) + square(_q2[p + n] - q2)) / (_gap * _gap);
        order += w * std::sqrt(S2);
        mean1 += w * q1;
        mean2 += w * q2;
        relax += w * 2 * (square(_h1[p]) + square(_h2[p]));
        speed += w * (square(_u[p]) + square(_v[p]));
        spin += w * square(_w[p]);
        power += w * 2 * _alpha * (q1 * _e1[p] + q2 * _e2[p]);
      }
    const double each = 1.0 / (_last * static_cast<double>(n));
    int plus = 0, minus = 0;
    for (const Spot& s : spots()) (s.size > 0 ? plus : minus)++;
    return {{"energy", each * energy}, {"order", each * order}, {"nematic", 2 * each * std::hypot(mean1, mean2)}, {"relax", each * relax}, {"speed", std::sqrt(each * speed)}, {"spin", std::sqrt(each * spin)},
      {"power", each * power}, {"viscous", each * (_eta * spin + _friction * speed)}, {"through", _psiRe[_last * _stride] / _height}, {"plus", static_cast<double>(plus)}, {"minus", static_cast<double>(minus)}};
  }

  Strengths Channel::strengths()
  {
    flow();
    Strengths out;
    for (int k = 1; k < _count; k++)
    {
      double sum = 0;
      for (int j = 1; j < _last; j++)
      {
        const int p = j * _stride + k;
        for (const Field* f : {&_su, &_sv}) sum += static_cast<double>(f->re[p]) * f->re[p] + static_cast<double>(f->im[p]) * f->im[p];
      }
      out.k.push_back(_k[k]);
      out.s.push_back(sum / _last * length() / (2 * M_PI));
    }
    return out;
  }

  std::vector<Spot> Channel::spots()
  {
    Array a, b, ax, ay, bx, by;
    const Field &f = _fields[0], &g = _fields[1];
    make(a, b, f, g);
    make(_row, ax, bx, [&](int p) { const float k = _k[p % _stride];  return Two{-k * f.im[p], k * f.re[p], -k * g.im[p], k * g.re[p]}; });
    slope(a, ay);
    slope(b, by);
    return defects(a, b, ax, ay, bx, by);
  }
}
